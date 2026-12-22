// Verifies the signature a game server puts on match results (same text as Rules/MatchFlow.h and Services/results/results.mjs).
import { createHmac, createHash, timingSafeEqual } from 'node:crypto';
export const canonicalResult = (match, rows) => `v1|${match}` + [...rows].sort((a, b) => (String(a.playerId) < String(b.playerId) ? -1 : String(a.playerId) > String(b.playerId) ? 1 : 0)).map((r) => `|${r.playerId}:${r.placement}:${r.eliminations}:${r.secondsAlive}`).join('');
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };
/** Returns null when the body is correctly signed, otherwise the error code. */
export function checkResultSignature(key, body) {
  if (!body || typeof body.match !== 'string' || !Array.isArray(body.players)) return 'bad_players';
  if (!same(createHmac('sha256', key).update(canonicalResult(body.match, body.players)).digest('hex'), body.signature ?? '')) return 'bad_signature';
  if (!same(createHash('sha256').update(canonicalResult(body.match, body.players)).digest('hex').slice(0, 32), body.idempotencyKey ?? '')) return 'bad_idempotency_key';
  return null;
}
