// Behavioural cheat detection (phase 24.3). Rule-based first, per skill bucket; a score sends a player to HUMAN review. Nothing here bans anybody on a single number.
import { fail } from '../shared/errors.mjs';
export const FEATURES = ['accuracy', 'headshotRate', 'reactionMs', 'aimSnapDegPerSec', 'hiddenAimRatio', 'speedViolations', 'kdJump'];
const LOWER_IS_SUSPICIOUS = new Set(['reactionMs']);
/** Impossible values need no statistics: a human cannot react in under 80 ms median or hit 100% over 40 shots. */
export const HARD = [['reactionMs', (v, s) => v < 80 && s.shots >= 20, 'median reaction under 80 ms'], ['accuracy', (v, s) => v >= 0.999 && s.shots >= 40, 'perfect accuracy over 40 shots'], ['speedViolations', (v) => v >= 5, 'repeated movement speed violations'], ['hiddenAimRatio', (v, s) => v >= 0.6 && s.shots >= 20, 'aims at hidden players most of the time']];
export class Baselines {
  constructor() { this.b = new Map(); }
  bucket(mmr) { return Math.min(5, Math.max(0, Math.floor(mmr / 300))); }
  add(mmr, f) { const k = this.bucket(mmr), m = this.b.get(k) ?? Object.fromEntries(FEATURES.map((n) => [n, { n: 0, mean: 0, m2: 0 }])); for (const n of FEATURES) if (Number.isFinite(f[n])) { const s = m[n]; s.n++; const d = f[n] - s.mean; s.mean += d / s.n; s.m2 += d * (f[n] - s.mean); } this.b.set(k, m); }
  z(mmr, name, v) { const s = this.b.get(this.bucket(mmr))?.[name]; if (!s || s.n < 30) return 0; const sd = Math.sqrt(s.m2 / (s.n - 1)) || 1e-9; const z = (v - s.mean) / sd; return LOWER_IS_SUSPICIOUS.has(name) ? -z : z; }
}
export function score(baselines, player) {
  const reasons = [], zs = {}; for (const [name, test, why] of HARD) if (player.f[name] !== undefined && test(player.f[name], player.f)) reasons.push(`hard: ${why}`);
  for (const n of FEATURES) { if (player.f[n] === undefined) continue; const z = baselines.z(player.mmr, n, player.f[n]); zs[n] = +z.toFixed(2); if (z >= 4) reasons.push(`${n} z=${z.toFixed(1)}`); }
  const high = Object.values(zs).filter((z) => z >= 4).length, hard = reasons.filter((r) => r.startsWith('hard')).length; const s = hard * 40 + high * 25 + Object.values(zs).filter((z) => z >= 3 && z < 4).length * 5;
  return { score: Math.min(100, s), reasons, action: hard + high >= 2 || s >= 60 ? 'review_urgent' : s >= 25 ? 'review' : 'none' };
}
/** Evidence: positions at 10 Hz and shot events for flagged players only, kept 14 days. */
export class Evidence {
  constructor({ now = Date.now, days = 14 } = {}) { Object.assign(this, { now, days }); this.rec = new Map(); }
  start(match, player) { this.rec.set(`${match}|${player}`, { match, player, at: this.now(), pos: [], shots: [] }); }
  sample(match, player, t, x, y, z) { const r = this.rec.get(`${match}|${player}`); if (r && (r.pos.length === 0 || t - r.pos.at(-1)[0] >= 99)) r.pos.push([t, x, y, z]); }
  shot(match, player, e) { this.rec.get(`${match}|${player}`)?.shots.push(e); }
  purge() { const cut = this.now() - this.days * 86400e3; let n = 0; for (const [k, r] of this.rec) if (r.at < cut) { this.rec.delete(k); n++; } return n; }
  view(key) { return this.rec.get(key) ?? null; }
}
/** Ban pipeline: reviewers confirm; the strike count sets the length. Hardware bans are a switch that stays off unless local law allows it. */
export class BanPipeline {
  constructor({ moderation, hardwareBans = false, now = Date.now }) { Object.assign(this, { moderation, hardwareBans, now }); this.strikes = new Map(); this.cases = []; }
  open(player, detection) { const c = { id: this.cases.length + 1, player, detection, state: 'open' }; this.cases.push(c); return c; }
  confirm(actor, caseId, { deviceHash = null } = {}) {
    const c = this.cases.find((x) => x.id === caseId); if (!c || c.state !== 'open') fail(404, 'no_open_case'); const n = (this.strikes.get(c.player) ?? 0) + 1; this.strikes.set(c.player, n);
    const kind = n >= 3 ? 'ban' : 'suspend', days = n === 1 ? 7 : 30; const s = this.moderation.sanction(actor, c.player, kind, kind === 'ban' ? {} : { days, reason: 'confirmed cheating' }); c.state = 'confirmed'; return { sanction: s, strike: n, hardwareBan: this.hardwareBans && n >= 3 && deviceHash ? deviceHash : null };
  }
  dismiss(actor, caseId) { const c = this.cases.find((x) => x.id === caseId); if (!c) fail(404, 'no_open_case'); c.state = 'dismissed'; this.moderation.log(actor, 'dismiss_case', { caseId }); }
}
