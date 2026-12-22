// UNIQUE COMBAT backend rules (Phases 15, 18, 19, 20, 24). No dependencies: Node 24 built-ins only.
import { DatabaseSync } from 'node:sqlite';
import { validAppearance } from './appearance.mjs';
import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';

export class ApiError extends Error { constructor(status, code) { super(code); this.status = status; this.code = code; } }
const fail = (status, code) => { throw new ApiError(status, code); };
const str = (v, min, max, code) => (typeof v === 'string' && v.length >= min && v.length <= max ? v : fail(400, code));
const sha = (s) => createHash('sha256').update(s).digest('hex');

export const MODES = { solo: 1, duo: 2, squad: 4 };
export const CATALOG = [
  { id: 'outfit_tidewarden', name: 'Tidewarden', slot: 'outfit', price: 800 }, { id: 'outfit_emberwright', name: 'Emberwright', slot: 'outfit', price: 1200 },
  { id: 'outfit_frostline', name: 'Frostline', slot: 'outfit', price: 800 }, { id: 'outfit_mesa_runner', name: 'Mesa Runner', slot: 'outfit', price: 500 },
  { id: 'glider_kitewing', name: 'Kitewing', slot: 'glider', price: 500 }, { id: 'glider_lantern', name: 'Lantern Drift', slot: 'glider', price: 800 },
  { id: 'tool_gearpick', name: 'Gearpick', slot: 'tool', price: 500 }, { id: 'tool_reefhook', name: 'Reefhook', slot: 'tool', price: 800 },
  { id: 'trail_aurora', name: 'Aurora Trail', slot: 'trail', price: 300 }, { id: 'trail_cinders', name: 'Cinder Trail', slot: 'trail', price: 300 } ];
export const xpForLevel = (level) => 500 + 100 * (level - 1);        // XP needed to go from level to level+1
export function levelFromXp(xp) { let level = 1; while (level < 200 && xp >= xpForLevel(level)) { xp -= xpForLevel(level); level++; } return { level, into: xp, next: xpForLevel(level) }; }
export function matchXp({ placement, eliminations, secondsAlive }) {  // mirrors UCRules::XpForMatch
  const place = placement === 1 ? 300 : placement > 0 && placement <= 5 ? 150 : placement > 0 && placement <= 20 ? 75 : 0;
  return place + Math.min(99, Math.max(0, eliminations)) * 50 + Math.floor(Math.min(40, Math.max(0, secondsAlive / 60)) * 10);
}

export class Core {
  constructor({ path = ':memory:', secret, now = Date.now, minPlayers = 2, maxPlayers = 60, maxWaitMs = 60000 } = {}) {
    if (!secret || secret.length < 32) throw new Error('TOKEN_SECRET must be at least 32 characters');
    Object.assign(this, { secret, now, minPlayers, maxPlayers, maxWaitMs });
    this.queue = new Map(); this.servers = new Map(); this.tickets = new Map(); this.assigned = new Map(); this.parties = new Map(); this.partyOf = new Map();
    this.db = new DatabaseSync(path);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
      CREATE TABLE IF NOT EXISTS players(id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, device TEXT NOT NULL UNIQUE, xp INTEGER NOT NULL DEFAULT 0, wins INTEGER NOT NULL DEFAULT 0, elims INTEGER NOT NULL DEFAULT 0, matches INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS ledger(seq INTEGER PRIMARY KEY AUTOINCREMENT, player TEXT NOT NULL REFERENCES players(id), amount INTEGER NOT NULL, reason TEXT NOT NULL, idem TEXT NOT NULL, at INTEGER NOT NULL, UNIQUE(player, idem));
      CREATE TABLE IF NOT EXISTS owned(player TEXT NOT NULL REFERENCES players(id), item TEXT NOT NULL, PRIMARY KEY(player, item));
      CREATE TABLE IF NOT EXISTS loadout(player TEXT NOT NULL REFERENCES players(id), slot TEXT NOT NULL, item TEXT NOT NULL, PRIMARY KEY(player, slot));
      CREATE TABLE IF NOT EXISTS links(a TEXT NOT NULL REFERENCES players(id), b TEXT NOT NULL REFERENCES players(id), kind TEXT NOT NULL CHECK(kind IN('request','friend','block')), PRIMARY KEY(a, b));
      CREATE TABLE IF NOT EXISTS results(match TEXT NOT NULL, player TEXT NOT NULL REFERENCES players(id), body TEXT NOT NULL, PRIMARY KEY(match, player));
      CREATE TABLE IF NOT EXISTS reports(id INTEGER PRIMARY KEY AUTOINCREMENT, reporter TEXT NOT NULL, target TEXT NOT NULL, reason TEXT NOT NULL, at INTEGER NOT NULL);
      CREATE TRIGGER IF NOT EXISTS ledger_no_update BEFORE UPDATE ON ledger BEGIN SELECT RAISE(ABORT, 'ledger is append-only'); END;
      CREATE TRIGGER IF NOT EXISTS ledger_no_delete BEFORE DELETE ON ledger BEGIN SELECT RAISE(ABORT, 'ledger is append-only'); END;`);
    if (!this.all('PRAGMA table_info(players)').some((c) => c.name === 'appearance')) this.db.exec('ALTER TABLE players ADD COLUMN appearance TEXT');   // older databases
  }
  get(sql, ...a) { return this.db.prepare(sql).get(...a); }
  all(sql, ...a) { return this.db.prepare(sql).all(...a); }
  run(sql, ...a) { return this.db.prepare(sql).run(...a); }
  tx(fn) { this.db.exec('BEGIN IMMEDIATE'); try { const r = fn(); this.db.exec('COMMIT'); return r; } catch (e) { this.db.exec('ROLLBACK'); throw e; } }

  // ---- identity
  sign(id, ttlMs = 12 * 3600e3) { const p = Buffer.from(JSON.stringify({ id, exp: this.now() + ttlMs })).toString('base64url'); return `${p}.${createHmac('sha256', this.secret).update(p).digest('base64url')}`; }
  verify(token) {
    const [p, s, extra] = String(token ?? '').split('.');
    if (!p || !s || extra !== undefined) fail(401, 'bad_token');
    const want = createHmac('sha256', this.secret).update(p).digest(), got = Buffer.from(s, 'base64url');
    if (got.length !== want.length || !timingSafeEqual(got, want)) fail(401, 'bad_token');
    const { id, exp } = JSON.parse(Buffer.from(p, 'base64url'));
    if (exp < this.now()) fail(401, 'expired_token');
    if (!this.get('SELECT 1 FROM players WHERE id=?', id)) fail(401, 'unknown_player');
    return id;
  }
  /** deviceKey is a random secret made and stored by the game client; only its hash is kept. */
  guest({ deviceKey, name }) {
    const device = sha(str(deviceKey, 32, 128, 'bad_device_key'));
    let row = this.get('SELECT id FROM players WHERE device=?', device);
    if (!row) {
      if (typeof name !== 'string' || !/^[A-Za-z0-9_]{3,16}$/.test(name)) fail(400, 'bad_name');
      if (this.get('SELECT 1 FROM players WHERE name=?', name)) fail(409, 'name_taken');
      row = { id: randomUUID() };
      this.tx(() => { this.run('INSERT INTO players(id,name,device,created) VALUES(?,?,?,?)', row.id, name, device, this.now()); this.credit(row.id, 500, 'welcome', 'welcome'); });
    }
    return { playerId: row.id, token: this.sign(row.id) };
  }
  // ---- profile and wallet
  credit(player, amount, reason, idem) { this.run('INSERT INTO ledger(player,amount,reason,idem,at) VALUES(?,?,?,?,?)', player, amount, reason, idem, this.now()); }
  balance(player) { return this.get('SELECT COALESCE(SUM(amount),0) AS n FROM ledger WHERE player=?', player).n; }
  profile(id) {
    const p = this.get('SELECT name,xp,wins,elims,matches,appearance FROM players WHERE id=?', id) ?? fail(404, 'no_player');
    return { id, ...p, ...levelFromXp(p.xp), coins: this.balance(id), owned: this.all('SELECT item FROM owned WHERE player=?', id).map((r) => r.item),
      loadout: Object.fromEntries(this.all('SELECT slot,item FROM loadout WHERE player=?', id).map((r) => [r.slot, r.item])) };
  }
  setAppearance(id, { appearance }) { if (!validAppearance(appearance)) fail(400, 'bad_appearance'); this.run('UPDATE players SET appearance=? WHERE id=?', appearance, id); return { appearance }; }
  /** Six items per UTC day; the same for everyone and stable all day. */
  shop() {
    const day = new Date(this.now()).toISOString().slice(0, 10);
    const items = CATALOG.map((i) => [sha(day + i.id), i]).sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(0, 6).map(([, i]) => i);
    return { day, endsAt: Date.parse(day) + 864e5, items };
  }
  buy(player, { itemId, idempotencyKey }) {
    const idem = `buy:${str(idempotencyKey, 8, 64, 'bad_idempotency_key')}`;
    return this.tx(() => {
      const done = this.get('SELECT reason FROM ledger WHERE player=? AND idem=?', player, idem);
      if (done) return done.reason === `buy:${itemId}` ? { coins: this.balance(player), itemId, repeated: true } : fail(409, 'idempotency_conflict');
      const item = this.shop().items.find((i) => i.id === itemId) ?? fail(404, 'not_in_shop');
      if (this.get('SELECT 1 FROM owned WHERE player=? AND item=?', player, itemId)) fail(409, 'already_owned');
      if (this.balance(player) < item.price) fail(402, 'not_enough_coins');
      this.credit(player, -item.price, `buy:${itemId}`, idem);
      this.run('INSERT INTO owned VALUES(?,?)', player, itemId);
      return { coins: this.balance(player), itemId, repeated: false };
    });
  }
  equip(player, { itemId }) {
    const item = CATALOG.find((i) => i.id === itemId) ?? fail(404, 'no_item');
    if (!this.get('SELECT 1 FROM owned WHERE player=? AND item=?', player, itemId)) fail(403, 'not_owned');
    this.run('INSERT INTO loadout VALUES(?,?,?) ON CONFLICT(player,slot) DO UPDATE SET item=excluded.item', player, item.slot, itemId);
    return { [item.slot]: itemId };
  }
  // ---- social
  byName(name) { return this.get('SELECT id FROM players WHERE name=?', String(name ?? ''))?.id ?? fail(404, 'no_player'); }
  link(a, b) { return this.get('SELECT kind FROM links WHERE a=? AND b=?', a, b)?.kind; }
  setLink(a, b, kind) { this.run('INSERT INTO links VALUES(?,?,?) ON CONFLICT(a,b) DO UPDATE SET kind=excluded.kind', a, b, kind); }
  addFriend(me, { name }) {
    const other = this.byName(name);
    if (other === me) fail(400, 'self');
    if (this.link(me, other) === 'block') fail(409, 'unblock_first');
    if (this.link(other, me) === 'block') return { status: 'requested' };   // never reveal a block
    if (this.link(me, other) === 'friend') return { status: 'friends' };
    if (this.link(other, me) === 'request') { this.tx(() => { this.setLink(me, other, 'friend'); this.setLink(other, me, 'friend'); }); return { status: 'friends' }; }
    this.setLink(me, other, 'request'); return { status: 'requested' };
  }
  removeFriend(me, { name }) { const o = this.byName(name); this.tx(() => { this.run("DELETE FROM links WHERE a=? AND b=?", me, o); this.run("DELETE FROM links WHERE a=? AND b=? AND kind<>'block'", o, me); }); return { ok: true }; }
  block(me, { name }) { const o = this.byName(name); if (o === me) fail(400, 'self'); this.tx(() => { this.setLink(me, o, 'block'); this.run("DELETE FROM links WHERE a=? AND b=? AND kind<>'block'", o, me); }); return { ok: true }; }
  friends(me) {
    const named = (sql) => this.all(sql, me).map((r) => r.name);
    return { friends: named("SELECT name FROM links JOIN players ON id=b WHERE a=? AND kind='friend' ORDER BY name"), incoming: named("SELECT name FROM links JOIN players ON id=a WHERE b=? AND kind='request' ORDER BY name"), blocked: named("SELECT name FROM links JOIN players ON id=b WHERE a=? AND kind='block' ORDER BY name") };
  }
  report(me, { name, reason }) {
    if (!['cheating', 'harassment', 'name', 'griefing'].includes(reason)) fail(400, 'bad_reason');
    this.run('INSERT INTO reports(reporter,target,reason,at) VALUES(?,?,?,?)', me, this.byName(name), reason, this.now()); return { ok: true };
  }
  // ---- parties
  createParty(me) { this.leaveParty(me); let code; do code = randomBytes(4).toString('hex').toUpperCase(); while (this.parties.has(code)); this.parties.set(code, { leader: me, members: [me] }); this.partyOf.set(me, code); return this.party(me); }
  party(me) { const code = this.partyOf.get(me); if (!code) return null; const p = this.parties.get(code); return { code, leader: this.profile(p.leader).name, members: p.members.map((m) => this.profile(m).name) }; }
  joinParty(me, { code }) {
    const p = this.parties.get(String(code ?? '').toUpperCase()) ?? fail(404, 'no_party');
    if (p.members.includes(me)) return this.party(me);
    if (p.members.length >= 4) fail(409, 'party_full');
    if (p.members.some((m) => this.link(m, me) === 'block' || this.link(me, m) === 'block')) fail(404, 'no_party');
    if (this.queue.has(p.leader)) fail(409, 'party_in_queue');
    this.leaveParty(me); p.members.push(me); this.partyOf.set(me, String(code).toUpperCase()); return this.party(me);
  }
  leaveParty(me) {
    const code = this.partyOf.get(me); if (!code) return { ok: true };
    const p = this.parties.get(code); this.queue.delete(p.leader); this.partyOf.delete(me);
    p.members = p.members.filter((m) => m !== me);
    if (!p.members.length) this.parties.delete(code); else if (p.leader === me) p.leader = p.members[0];
    return { ok: true };
  }
  // ---- matchmaking
  enqueue(me, { mode, region = 'eu' }) {
    const size = Object.hasOwn(MODES, mode) ? MODES[mode] : fail(400, 'bad_mode');
    if (!/^[a-z]{2,8}$/.test(region)) fail(400, 'bad_region');
    const party = this.parties.get(this.partyOf.get(me));
    if (party && party.leader !== me) fail(403, 'leader_only');
    const members = party ? [...party.members] : [me];
    if (members.length > size) fail(409, 'party_too_big');
    for (const m of members) this.assigned.delete(m);
    this.queue.set(me, { members, mode, region, since: this.now() });
    this.tick(); return this.status(me);
  }
  cancel(me) { this.queue.delete(me); return { ok: true }; }
  status(me) {
    this.tick();
    const a = this.assigned.get(me);
    if (a) return { state: 'matched', address: a.address, ticket: a.ticket };
    for (const q of this.queue.values()) if (q.members.includes(me)) return { state: 'queued', waitedMs: this.now() - q.since };
    return { state: 'idle' };
  }
  registerServer({ serverId, address, region, state }) {
    str(serverId, 1, 80, 'bad_server'); str(address, 3, 120, 'bad_address');
    if (!['ready', 'busy', 'gone'].includes(state)) fail(400, 'bad_state');
    if (state === 'gone') this.servers.delete(serverId);
    else { const old = this.servers.get(serverId); 
      // A fresh assignment survives 'ready' heartbeats until its tickets expire; otherwise one server could get two matches.
        const held = old?.match && (state === 'busy' || this.now() - old.matchedAt < 60000);
        this.servers.set(serverId, { address, region, seen: this.now(), state: held ? 'busy' : state, match: held ? old.match : null, matchedAt: old?.matchedAt ?? 0 }); }
    this.tick(); return { ok: true };
  }
  /** Oldest first. Starts when full, or when the minimum is met and the oldest entry has waited long enough. */
  tick() {
    const t = this.now();
    for (const [id, s] of this.servers) if (t - s.seen > 30000) this.servers.delete(id);
    for (const [k, v] of this.tickets) if (v.exp < t) { this.tickets.delete(k); if (this.assigned.get(v.player)?.ticket === k) this.assigned.delete(v.player); }
    const groups = Map.groupBy([...this.queue.entries()].sort((a, b) => a[1].since - b[1].since), ([, q]) => `${q.mode}/${q.region}`);
    for (const entries of groups.values()) {
      const picked = []; let n = 0;
      for (const e of entries) if (n + e[1].members.length <= this.maxPlayers) { picked.push(e); n += e[1].members.length; }
      if (n < this.minPlayers || (n < this.maxPlayers && t - entries[0][1].since < this.maxWaitMs)) continue;
      const found = [...this.servers.entries()].find(([, s]) => s.state === 'ready' && !s.match && s.region === entries[0][1].region);
      if (!found) continue;
      const [serverId, server] = found; server.match = randomUUID(); server.state = 'busy'; server.matchedAt = t;
      picked.forEach(([leader, q], partyIndex) => {
        this.queue.delete(leader);
        for (const player of q.members) { const ticket = randomBytes(24).toString('base64url'); this.tickets.set(ticket, { player, serverId, match: server.match, mode: q.mode, party: partyIndex, exp: t + 60000 }); this.assigned.set(player, { address: server.address, ticket }); }
      });
    }
  }
  /** Called by a game server when a client connects. One use, one server, 60 seconds. */
  consumeTicket({ ticket, serverId }) {
    const t = this.tickets.get(ticket);
    if (!t || t.exp < this.now() || t.serverId !== serverId) fail(403, 'bad_ticket');
    this.tickets.delete(ticket); this.assigned.delete(t.player);
    const p = this.profile(t.player);
    return { playerId: t.player, name: p.name, match: t.match, party: t.party, teamSize: MODES[t.mode], loadout: p.loadout, appearance: p.appearance ?? '' };
  }
  submitResults({ match, players }) {
    str(match, 8, 64, 'bad_match');
    if (!Array.isArray(players) || !players.length || players.length > 100) fail(400, 'bad_players');
    const int = (v, max) => (Number.isInteger(v) && v >= 0 && v <= max ? v : fail(400, 'bad_number'));
    return this.tx(() => {
      let applied = 0;
      for (const r of players) {
        const row = { placement: int(r.placement, 100), eliminations: int(r.eliminations, 99), secondsAlive: int(r.secondsAlive, 7200) };
        if (!this.get('SELECT 1 FROM players WHERE id=?', String(r.playerId))) fail(400, 'bad_player');
        if (!this.run('INSERT OR IGNORE INTO results VALUES(?,?,?)', match, r.playerId, JSON.stringify(row)).changes) continue;   // resend is safe
        const xp = matchXp(row);
        this.run('UPDATE players SET xp=xp+?, wins=wins+?, elims=elims+?, matches=matches+1 WHERE id=?', xp, row.placement === 1 ? 1 : 0, row.eliminations, r.playerId);
        if (xp >= 10) this.credit(r.playerId, Math.floor(xp / 10), 'match', `match:${match}`);
        applied++;
      }
      return { applied };
    });
  }
  /** Account deletion: erases identity, keeps anonymous ledger rows. */
  deleteAccount(me) {
    this.leaveParty(me); this.queue.delete(me); this.assigned.delete(me);
    this.tx(() => { this.run('DELETE FROM links WHERE a=? OR b=?', me, me); this.run('DELETE FROM loadout WHERE player=?', me); this.run('DELETE FROM reports WHERE reporter=?', me);
      this.run('UPDATE players SET name=?, device=?, appearance=NULL WHERE id=?', `deleted-${me}`, randomUUID(), me); });
    return { ok: true };
  }
}
