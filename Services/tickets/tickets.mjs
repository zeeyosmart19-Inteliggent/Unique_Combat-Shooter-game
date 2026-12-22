// Join tickets: HS256 JWTs signed by the matchmaker with a per-match key that only the allocated game server also holds.
// The game server (Rules/JoinTicket.h, same bytes) checks signature, match id, player id and expiry, and refuses a ticket it has seen before.
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { ApiError } from '../shared/errors.mjs';
const b64u = (s) => Buffer.from(s).toString('base64url');
/** Per-match key derived from the service secret, so the matchmaker stores nothing: key = HMAC(master, "match-key|" + matchId). */
export const deriveMatchKey = (master, matchId) => createHmac('sha256', master).update(`match-key|${matchId}`).digest('base64url');
export function signJoinTicket({ matchKey, matchId, playerId, team = 0, now = Date.now, ttlSec = 120, jti = randomUUID() }) {
  const iat = Math.floor(now() / 1000), h = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' })), p = b64u(JSON.stringify({ mid: matchId, pid: playerId, team, jti, iat, exp: iat + ttlSec }));
  return `${h}.${p}.${createHmac('sha256', matchKey).update(`${h}.${p}`).digest('base64url')}`;
}
/** seen is a Set of jti values the game server has already accepted (kept for the life of the match). */
export function verifyJoinTicket(token, { matchKey, matchId, now = Date.now, seen = new Set() }) {
  const bad = (c) => { throw new ApiError(403, c); };
  const parts = String(token ?? '').split('.'); if (parts.length !== 3) bad('bad_ticket');
  const want = createHmac('sha256', matchKey).update(`${parts[0]}.${parts[1]}`).digest(), got = Buffer.from(parts[2], 'base64url');
  if (got.length !== want.length || !timingSafeEqual(got, want)) bad('bad_ticket');
  let h, c; try { h = JSON.parse(Buffer.from(parts[0], 'base64url')); c = JSON.parse(Buffer.from(parts[1], 'base64url')); } catch { bad('bad_ticket'); }
  if (h.alg !== 'HS256') bad('bad_ticket'); if (c.mid !== matchId) bad('wrong_match'); if (typeof c.pid !== 'string' || !c.pid || typeof c.jti !== 'string') bad('bad_ticket');
  if (typeof c.exp !== 'number' || c.exp * 1000 < now()) bad('expired_ticket'); if (seen.has(c.jti)) bad('duplicate_ticket');
  seen.add(c.jti); return { playerId: c.pid, team: c.team ?? 0, jti: c.jti };
}
