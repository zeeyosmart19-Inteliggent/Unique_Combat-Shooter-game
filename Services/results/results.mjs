// Match results (Phase 15). The game server signs the results with HMAC-SHA256 (same canonical text as Rules/MatchFlow.h) and sends an idempotency key; a repeat changes nothing.
import { createHmac, createHash } from 'node:crypto';
import { ApiError, fail } from '../shared/errors.mjs';
import { safeEqual } from '../shared/crypto.mjs';
export const canonicalResult = (match, rows) => `v1|${match}` + [...rows].sort((a, b) => (a.playerId < b.playerId ? -1 : a.playerId > b.playerId ? 1 : 0)).map((r) => `|${r.playerId}:${r.placement}:${r.eliminations}:${r.secondsAlive}`).join('');
export const signResult = (key, match, rows) => createHmac('sha256', key).update(canonicalResult(match, rows)).digest('hex');
export const idempotencyKey = (match, rows) => createHash('sha256').update(canonicalResult(match, rows)).digest('hex').slice(0, 32);
export class ResultsService {
  constructor({ key, onApply, now = Date.now }) { if (!key || key.length < 32) throw new Error('result key must be at least 32 characters'); Object.assign(this, { key, onApply, now }); this.seen = new Map(); }
  /** knownMatches: set or function telling whether the match was really allocated, so results for invented matches are refused. */
  submit({ match, players, idempotencyKey: idem, signature }, isKnownMatch = () => true) {
    if (typeof match !== 'string' || match.length < 8 || match.length > 64) fail(400, 'bad_match'); if (!Array.isArray(players) || !players.length || players.length > 100) fail(400, 'bad_players');
    const int = (v, max) => (Number.isInteger(v) && v >= 0 && v <= max ? v : fail(400, 'bad_number'));
    const rows = players.map((r) => ({ playerId: String(r.playerId), placement: int(r.placement, 100), eliminations: int(r.eliminations, 99), secondsAlive: int(r.secondsAlive, 7200) }));
    if (!safeEqual(signResult(this.key, match, rows), String(signature ?? ''))) fail(401, 'bad_signature');
    if (!safeEqual(idempotencyKey(match, rows), String(idem ?? ''))) fail(400, 'bad_idempotency_key');
    if (!isKnownMatch(match)) fail(404, 'unknown_match');
    if (this.seen.has(idem)) return { applied: 0, repeated: true };
    const n = this.onApply?.(match, rows) ?? rows.length; this.seen.set(idem, this.now()); return { applied: n, repeated: false };
  }
}
