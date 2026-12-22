// Friends, presence and parties (phases 20.1 and 20.2). In-memory model with the real rules; production keeps the graph in PostgreSQL and presence in Redis with a WebSocket fan-out (not written).
import { fail } from '../shared/errors.mjs';
export const PARTY_CAP = { solo: 1, duo: 2, squad: 4, teambattle: 4 };
export class Social {
  constructor({ now = Date.now, maxFriends = 200, maxPending = 50, requestsPerHour = 20, searchesPerMinute = 10 } = {}) {
    Object.assign(this, { now, maxFriends, maxPending, requestsPerHour, searchesPerMinute }); this.names = new Map(); this.byName = new Map(); this.friends = new Map(); this.pending = new Map(); this.blocks = new Map(); this.privacy = new Map(); this.presence = new Map(); this.watchers = new Map(); this.hits = new Map();
  }
  add(id, name) { this.names.set(id, name); this.byName.set(name.toLowerCase(), id); for (const m of [this.friends, this.blocks]) m.set(id, new Set()); this.pending.set(id, { in: new Set(), out: new Set() }); this.privacy.set(id, { hideOnline: false, chat: 'everyone', partyInvites: 'friends' }); this.presence.set(id, { state: 'offline' }); }
  rate(key, max, windowMs) { const t = this.now(), h = (this.hits.get(key) ?? []).filter((x) => t - x < windowMs); if (h.length >= max) fail(429, 'slow_down'); h.push(t); this.hits.set(key, h); }
  isBlocked(by, other) { return this.blocks.get(by)?.has(other) ?? false; }
  /** Search never finds a player who blocked the searcher, and gives the same empty answer as for a name that does not exist. */
  search(me, text) { this.rate(`s:${me}`, this.searchesPerMinute, 60e3); const q = String(text).toLowerCase().trim(); if (q.length < 3) fail(400, 'too_short'); return [...this.byName].filter(([n, id]) => n.startsWith(q) && id !== me && !this.isBlocked(id, me) && !this.isBlocked(me, id)).slice(0, 10).map(([, id]) => ({ id, name: this.names.get(id) })); }
  request(me, name) {
    this.rate(`r:${me}`, this.requestsPerHour, 3600e3); const other = this.byName.get(String(name).toLowerCase()); if (!other || other === me) fail(404, 'no_player');
    if (this.isBlocked(me, other)) fail(409, 'you_blocked_them');
    if (this.friends.get(me).has(other)) return { status: 'friends' };
    if (this.isBlocked(other, me)) return { status: 'requested' };   // looks exactly like success: the blocked player is never told
    if (this.pending.get(me).in.has(other)) return this.accept(me, other);
    if (this.pending.get(me).out.size >= this.maxPending) fail(409, 'too_many_pending'); if (this.friends.get(me).size >= this.maxFriends) fail(409, 'friend_list_full');
    this.pending.get(me).out.add(other); this.pending.get(other).in.add(me); return { status: 'requested' };
  }
  accept(me, other) { if (!this.pending.get(me).in.has(other)) fail(404, 'no_request'); if (this.friends.get(me).size >= this.maxFriends || this.friends.get(other).size >= this.maxFriends) fail(409, 'friend_list_full'); this.pending.get(me).in.delete(other); this.pending.get(other).out.delete(me); this.friends.get(me).add(other); this.friends.get(other).add(me); return { status: 'friends' }; }
  decline(me, other) { this.pending.get(me).in.delete(other); this.pending.get(other).out.delete(me); return { ok: true }; }
  cancel(me, other) { this.pending.get(me).out.delete(other); this.pending.get(other).in.delete(me); return { ok: true }; }
  remove(me, other) { this.friends.get(me).delete(other); this.friends.get(other)?.delete(me); return { ok: true }; }
  block(me, other) { if (me === other) fail(400, 'self'); this.remove(me, other); this.decline(me, other); this.cancel(me, other); this.blocks.get(me).add(other); return { ok: true }; }
  unblock(me, other) { this.blocks.get(me).delete(other); return { ok: true }; }
  incoming(me) { return [...this.pending.get(me).in].filter((o) => !this.isBlocked(me, o)); }
  /** What `viewer` may see of `who`. Matrix: self sees all; hideOnline shows offline to everyone else (also to friends); rich info (mode, queue) only to friends and party mates; blocked either way sees offline. */
  seen(viewer, who, party = null) {
    const p = this.presence.get(who); if (viewer === who) return p; if (this.isBlocked(who, viewer) || this.isBlocked(viewer, who)) return { state: 'offline' };
    const mate = party && party.of(viewer) && party.of(viewer) === party.of(who); if (this.privacy.get(who).hideOnline && !mate) return { state: 'offline' };
    if (!this.friends.get(viewer).has(who) && !mate) return { state: 'offline' }; return p;
  }
  /** Presence is pushed to watchers the moment it changes, so the delay is one hop; the real figure depends on the WebSocket and Redis layer and has not been measured. */
  setPresence(who, state, party = null) { this.presence.set(who, state); for (const w of this.friends.get(who)) this.watchers.get(w)?.(who, this.seen(w, who, party)); }
  watch(me, fn) { this.watchers.set(me, fn); }
  erase(id) { for (const o of this.friends.get(id) ?? []) this.friends.get(o)?.delete(id); for (const [k, p] of this.pending) { p.in.delete(id); p.out.delete(id); } for (const b of this.blocks.values()) b.delete(id); this.byName.delete((this.names.get(id) ?? '').toLowerCase()); for (const m of [this.names, this.friends, this.pending, this.blocks, this.privacy, this.presence, this.watchers]) m.delete(id); }
  scan(id) { return [this.names, this.friends, this.pending, this.blocks, this.privacy, this.presence].reduce((n, m) => n + (m.has(id) ? 1 : 0), 0) + [...this.friends.values()].filter((s) => s.has(id)).length; }
  canChat(from, to) { if (this.isBlocked(to, from) || this.isBlocked(from, to)) return false; const c = this.privacy.get(to).chat; return c === 'everyone' || (c === 'friends' && this.friends.get(to).has(from)); }
}
const FINAL = new Set(['searching', 'matched']);
export class Parties {
  constructor({ social, version = '1.0.0' }) { Object.assign(this, { social, version }); this.parties = new Map(); this.member = new Map(); this.seq = 0; this.events = []; }
  of(a) { return this.member.get(a) ?? null; }
  get(id) { const p = this.parties.get(id); if (!p) fail(404, 'no_party'); return p; }
  create(leader, { mode = 'squad', version = this.version, access = 'friends' } = {}) { if (this.member.has(leader)) fail(409, 'already_in_party'); const id = `p${++this.seq}`; this.parties.set(id, { id, leader, members: [leader], mode, access, ready: new Set(), state: 'idle', versions: new Map([[leader, version]]), invites: new Set() }); this.member.set(leader, id); return id; }
  ev(p, type, who) { this.events.push({ party: p.id, type, who }); }
  invite(p, from, to) { const P = this.get(p); if (P.leader !== from && P.access !== 'open') fail(403, 'leader_only'); if (this.social.isBlocked(to, from) || this.social.isBlocked(from, to)) return { ok: true }; if (P.members.length >= PARTY_CAP[P.mode]) fail(409, 'party_full'); P.invites.add(to); return { ok: true }; }
  join(a, id, { version = this.version } = {}) {
    const P = this.get(id); if (this.member.has(a)) fail(409, 'already_in_party'); if (version !== P.versions.get(P.leader)) fail(409, 'version_mismatch');
    if (!P.invites.has(a) && !(P.access === 'open') && !(P.access === 'friends' && this.social.friends.get(P.leader).has(a))) fail(403, 'not_invited'); if (this.social.isBlocked(P.leader, a)) fail(403, 'not_invited');
    if (P.members.length >= PARTY_CAP[P.mode]) fail(409, 'party_full'); if (P.state !== 'idle') fail(409, 'party_busy'); P.members.push(a); P.versions.set(a, version); P.invites.delete(a); this.member.set(a, id); P.ready.clear(); return P;
  }
  setReady(a, ready) { const P = this.get(this.member.get(a)); if (P.state !== 'idle') fail(409, 'party_busy'); ready ? P.ready.add(a) : P.ready.delete(a); return P.members.every((m) => P.ready.has(m)); }
  /** Only the leader can start. The party must fit the mode; everybody must be ready (the leader counts as ready by pressing play). */
  startSearch(a) {
    const P = this.get(this.member.get(a) ?? fail(404, 'no_party')); if (P.leader !== a) fail(403, 'leader_only'); if (P.state !== 'idle') fail(409, 'party_busy');
    if (P.members.length > PARTY_CAP[P.mode]) fail(409, 'party_too_large_for_mode'); P.ready.add(a); if (!P.members.every((m) => P.ready.has(m))) fail(409, 'waiting_for_party'); P.state = 'searching'; return P.state;
  }
  setMode(a, mode) { const P = this.get(this.member.get(a)); if (P.leader !== a) fail(403, 'leader_only'); if (P.state !== 'idle') fail(409, 'party_busy'); P.mode = mode; P.ready.clear(); return P; }
  matched(id) { this.get(id).state = 'matched'; }
  leave(a, reason = 'left') {
    const id = this.member.get(a); if (!id) return null; const P = this.get(id); P.members = P.members.filter((m) => m !== a); P.ready.delete(a); P.versions.delete(a); this.member.delete(a);
    if (!P.members.length) { this.parties.delete(id); return null; }
    if (P.state === 'searching') { P.state = 'idle'; P.ready.clear(); this.ev(P, 'search_cancelled_member_left', a); }   // the search stops, nobody is matched with a hole in the team
    if (P.leader === a) { P.leader = P.members[0]; this.ev(P, 'new_leader', P.leader); } return P;
  }
  kick(by, who) { const P = this.get(this.member.get(by)); if (P.leader !== by) fail(403, 'leader_only'); if (who === by) fail(400, 'self'); if (!P.members.includes(who)) fail(404, 'not_member'); return this.leave(who, 'kicked'); }
  promote(by, who) { const P = this.get(this.member.get(by)); if (P.leader !== by) fail(403, 'leader_only'); if (!P.members.includes(who)) fail(404, 'not_member'); P.leader = who; return P; }
  disconnect(a) { return this.leave(a, 'offline'); }
}
