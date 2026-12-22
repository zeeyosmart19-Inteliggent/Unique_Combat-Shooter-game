// Passwords (argon2id), access tokens (Ed25519 JWT with key rotation) and small helpers. Everything comes from node:crypto.
import * as nc from 'node:crypto';
import { ApiError } from './errors.mjs';
const b64u = (b) => Buffer.from(b).toString('base64url');
export const sha256 = (s) => nc.createHash('sha256').update(s).digest('hex');
export const randomToken = (bytes = 32) => nc.randomBytes(bytes).toString('base64url');
export const safeEqual = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && nc.timingSafeEqual(x, y); };
// ---- argon2id, PHC string format. Parameters follow the OWASP minimum (19 MiB, 2 passes, 1 lane); raise them with a measured login time on the real hardware.
const ARGON = { memory: 19456, passes: 2, parallelism: 1, tagLength: 32 };
export function hashPassword(password, params = ARGON) {
  const salt = nc.randomBytes(16), tag = nc.argon2Sync('argon2id', { message: Buffer.from(password, 'utf8'), nonce: salt, ...params });
  return `$argon2id$v=19$m=${params.memory},t=${params.passes},p=${params.parallelism}$${b64u(salt)}$${b64u(tag)}`;
}
export function verifyPassword(password, phc) {
  const m = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([\w-]+)\$([\w-]+)$/.exec(phc ?? ''); if (!m) return false;
  const tag = Buffer.from(m[5], 'base64url'), got = nc.argon2Sync('argon2id', { message: Buffer.from(password, 'utf8'), nonce: Buffer.from(m[4], 'base64url'), memory: +m[1], passes: +m[2], parallelism: +m[3], tagLength: tag.length });
  return got.length === tag.length && nc.timingSafeEqual(got, tag);
}
export const needsRehash = (phc) => { const m = /m=(\d+),t=(\d+)/.exec(phc ?? ''); return !m || +m[1] < ARGON.memory || +m[2] < ARGON.passes; };
// ---- JWT, EdDSA. A key ring has one active signing key and older keys that still verify until they are removed.
export class KeyRing {
  constructor() { this.keys = new Map(); this.active = null; }
  static generate() { const r = new KeyRing(); r.rotate(); return r; }
  rotate() { const { publicKey, privateKey } = nc.generateKeyPairSync('ed25519'); const kid = b64u(nc.randomBytes(6)); this.keys.set(kid, { publicKey, privateKey, kid }); this.active = kid; return kid; }
  retire(kid) { if (kid === this.active) throw new Error('cannot retire the active key'); this.keys.delete(kid); }
  publicJwks() { return [...this.keys.values()].map((k) => ({ kid: k.kid, kty: 'OKP', crv: 'Ed25519', x: k.publicKey.export({ format: 'jwk' }).x })); }
}
export function signJwt(ring, claims) {
  const k = ring.keys.get(ring.active), h = b64u(JSON.stringify({ alg: 'EdDSA', typ: 'JWT', kid: k.kid })), p = b64u(JSON.stringify(claims));
  return `${h}.${p}.${b64u(nc.sign(null, Buffer.from(`${h}.${p}`), k.privateKey))}`;
}
export function verifyJwt(ring, token, { now = Date.now, aud, iss } = {}) {
  const bad = (code = 'bad_token') => { throw new ApiError(401, code); };
  const parts = String(token ?? '').split('.'); if (parts.length !== 3) bad();
  let header, claims; try { header = JSON.parse(Buffer.from(parts[0], 'base64url')); claims = JSON.parse(Buffer.from(parts[1], 'base64url')); } catch { bad(); }
  if (header.alg !== 'EdDSA') bad();   // never trust the header to pick another algorithm
  const k = ring.keys.get(header.kid); if (!k || !nc.verify(null, Buffer.from(`${parts[0]}.${parts[1]}`), k.publicKey, Buffer.from(parts[2], 'base64url'))) bad();
  if (typeof claims.exp !== 'number' || claims.exp * 1000 < now()) bad('expired_token');
  if (aud && claims.aud !== aud) bad(); if (iss && claims.iss !== iss) bad();
  return claims;
}
