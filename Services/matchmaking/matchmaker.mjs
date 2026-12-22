// Matchmaking (Phase 15). Tickets wait in pools; a match starts only with real players. There is no bot fill anywhere in this file, by design.
// Pools: mode + region + crossplay pool. Skill windows widen with waiting time. Parties are never split.
import { randomUUID } from 'node:crypto';
import { ApiError, fail } from '../shared/errors.mjs';
import { signJoinTicket, deriveMatchKey } from '../tickets/tickets.mjs';
export const MODES = { solo: 1, duo: 2, squad: 4 };
export const PLATFORMS = ['pc', 'console', 'mobile'];
export const DEFAULTS = { minPlayers: 20, maxPlayers: 100, softTimeoutMs: 60000, hardTimeoutMs: 600000, mmrBase: 150, mmrPerStep: 50, stepMs: 10000, mmrMax: 1000, maxPingMs: 150, expandPingMs: 200, expandAfterMs: 30000 };
export class Matchmaker {
  constructor({ allocator, secret, now = Date.now, cfg = {}, onMatch = () => {} }) {
    if (!secret || secret.length < 32) throw new Error('matchmaker secret must be at least 32 characters');
    Object.assign(this, { allocator, secret, now, cfg: { ...DEFAULTS, ...cfg }, onMatch }); this.tickets = new Map(); this.byPlayer = new Map(); this.matches = new Map();
    this.metrics = { enqueued: 0, matched: 0, matches: 0, expired: 0, allocFail: 0, waits: [], fills: [] };
  }
  /** One party per ticket. regions maps region name to measured ping in ms from the client. */
  enqueue({ players, mode, platform, crossplay = true, mmr, regions }) {
    if (!Object.hasOwn(MODES, mode)) fail(400, 'bad_mode'); if (!PLATFORMS.includes(platform)) fail(400, 'bad_platform');
    if (!Array.isArray(players) || !players.length || players.length > MODES[mode] || new Set(players).size !== players.length) fail(400, 'bad_party');
    if (!Number.isFinite(mmr) || mmr < 0 || mmr > 10000) fail(400, 'bad_mmr'); if (!regions || typeof regions !== 'object') fail(400, 'bad_regions');
    const ok = Object.entries(regions).filter(([r, ms]) => /^[a-z]{2,8}$/.test(r) && Number.isFinite(ms) && ms >= 0 && ms <= this.cfg.expandPingMs).sort((a, b) => a[1] - b[1]);
    if (!ok.length) fail(400, 'no_region_in_range');
    for (const p of players) if (this.byPlayer.has(p)) fail(409, 'already_queued');
    const t = { id: randomUUID(), players: [...players], mode, platform, pool: crossplay ? 'cross' : platform, mmr, regions: ok, since: this.now() };
    this.tickets.set(t.id, t); for (const p of players) this.byPlayer.set(p, t.id); this.metrics.enqueued += players.length; return { ticket: t.id };
  }
  cancel(player) { const id = this.byPlayer.get(player); if (id) this.remove(this.tickets.get(id)); return { ok: true }; }
  remove(t) { if (!t) return; this.tickets.delete(t.id); for (const p of t.players) this.byPlayer.delete(p); }
  status(player) {
    const m = this.matches.get(player); if (m) return { state: 'matched', ...m };
    const id = this.byPlayer.get(player); if (!id) return { state: 'idle' };
    const t = this.tickets.get(id); return { state: 'queued', waitedMs: this.now() - t.since, ...this.estimate(t) };
  }
  /** Honest estimate: how many players are waiting in the same pool, never a promise. */
  estimate(t) { const same = [...this.tickets.values()].filter((o) => o.mode === t.mode && o.pool === t.pool && o.regions[0][0] === t.regions[0][0]); return { poolPlayers: same.reduce((n, o) => n + o.players.length, 0), needed: this.cfg.minPlayers }; }
  window(t) { return Math.min(this.cfg.mmrMax, this.cfg.mmrBase + this.cfg.mmrPerStep * Math.floor((this.now() - t.since) / this.cfg.stepMs)); }
  eligible(t) { const waited = this.now() - t.since; return t.regions.filter(([, ms]) => ms <= this.cfg.maxPingMs || waited >= this.cfg.expandAfterMs).map(([r]) => r); }
  regionFor(t) { return this.eligible(t)[0] ?? t.regions[0][0]; }
  /** Call every second or so. Returns the matches started in this call. */
  async tick() {
    const t0 = this.now(), started = [];
    for (const t of [...this.tickets.values()]) if (t0 - t.since > this.cfg.hardTimeoutMs) { this.remove(t); this.metrics.expired += t.players.length; this.matches.set(t.players[0], { state: 'no_match' }); for (const p of t.players) this.matches.set(p, { state: 'no_match' }); }
    const groups = Map.groupBy([...this.tickets.values()].sort((a, b) => a.since - b.since), (t) => `${t.mode}|${t.pool}|${this.regionFor(t)}`);
    for (const [key, list] of groups) {
      const region = key.split('|')[2], taken = new Set();
      while (true) {
        const rest = list.filter((t) => !taken.has(t.id)); if (!rest.length) break;
        const seed = rest[0], w = this.window(seed), picked = []; let n = 0;
        for (const t of rest) { if (n + t.players.length > this.cfg.maxPlayers) continue; if (Math.abs(t.mmr - seed.mmr) > Math.max(w, this.window(t))) continue; picked.push(t); n += t.players.length; }
        const waited = t0 - seed.since, enough = n >= this.cfg.minPlayers, full = n >= this.cfg.maxPlayers;
        if (!(full || (enough && waited >= this.cfg.softTimeoutMs))) break;   // not enough real players yet; nobody is padded in
        const m = await this.start(picked, seed.mode, region);
        if (!m) break; for (const t of picked) taken.add(t.id); started.push(m);
      }
    }
    return started;
  }
  async start(picked, mode, region) {
    const matchId = randomUUID(), matchKey = deriveMatchKey(this.secret, matchId); let server;
    // the group's own region first, then any other region every picked player may use (a far region only counts after the wait rule)
    const common = picked.map((t) => this.eligible(t)).reduce((a, b) => a.filter((r) => b.includes(r))), tryOrder = [region, ...common.filter((r) => r !== region)];
    for (const r of tryOrder) {
      try { server = await this.allocator.allocate({ region: r, matchId, mode, matchKey, players: picked.reduce((n, t) => n + t.players.length, 0) }); region = r; break; }
      catch (e) { this.metrics.allocFail++; }
    }
    if (!server) return null;   // tickets stay queued with their original wait time
    const parties = picked.map((t, i) => ({ team: i, players: t.players })), now = this.now();
    for (const [i, t] of picked.entries()) {
      this.remove(t); this.metrics.waits.push(now - t.since);
      for (const p of t.players) this.matches.set(p, { address: `${server.host}:${server.port}`, matchId, joinTicket: signJoinTicket({ matchKey, matchId, playerId: p, team: i, now: this.now }) });
    }
    const total = picked.reduce((n, t) => n + t.players.length, 0); this.metrics.matches++; this.metrics.matched += total; this.metrics.fills.push(total / this.cfg.maxPlayers);
    const out = { matchId, region, mode, server, parties, players: total }; this.onMatch(out); return out;
  }
  /** Prometheus text. Names are stable; labels carry mode and pool only (no player data). */
  metricsText() {
    const sum = (a) => a.reduce((x, y) => x + y, 0), avg = (a) => (a.length ? sum(a) / a.length : 0), L = [];
    const q = new Map(); for (const t of this.tickets.values()) { const k = `mode="${t.mode}",pool="${t.pool}"`; q.set(k, (q.get(k) ?? 0) + t.players.length); }
    L.push('# TYPE uc_mm_queue_players gauge'); for (const [k, v] of q) L.push(`uc_mm_queue_players{${k}} ${v}`);
    L.push('# TYPE uc_mm_enqueued_total counter', `uc_mm_enqueued_total ${this.metrics.enqueued}`, '# TYPE uc_mm_matches_total counter', `uc_mm_matches_total ${this.metrics.matches}`, '# TYPE uc_mm_alloc_failures_total counter', `uc_mm_alloc_failures_total ${this.metrics.allocFail}`,
      '# TYPE uc_mm_expired_total counter', `uc_mm_expired_total ${this.metrics.expired}`, '# TYPE uc_mm_wait_seconds_avg gauge', `uc_mm_wait_seconds_avg ${(avg(this.metrics.waits) / 1000).toFixed(2)}`, '# TYPE uc_mm_fill_ratio_avg gauge', `uc_mm_fill_ratio_avg ${avg(this.metrics.fills).toFixed(3)}`);
    return L.join('\n') + '\n';
  }
}
