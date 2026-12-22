// Time-based one-time passwords (RFC 6238) for the optional second login step, plus single-use backup codes.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const base32 = (buf) => { let bits = '', out = ''; for (const b of buf) bits += b.toString(2).padStart(8, '0'); for (let i = 0; i < bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)]; return out; };
export const fromBase32 = (s) => { let bits = ''; for (const c of s.replace(/=+$/, '')) bits += B32.indexOf(c).toString(2).padStart(5, '0'); const o = []; for (let i = 0; i + 8 <= bits.length; i += 8) o.push(parseInt(bits.slice(i, i + 8), 2)); return Buffer.from(o); };
export function totp(secret, ms, { digits = 6, step = 30, algo = 'sha1' } = {}) {
  const ctr = Buffer.alloc(8); ctr.writeBigUInt64BE(BigInt(Math.floor(ms / 1000 / step))); const h = createHmac(algo, secret).update(ctr).digest(), o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 10 ** digits).padStart(digits, '0');
}
export class Mfa {
  constructor({ now = Date.now, window = 1 } = {}) { Object.assign(this, { now, window }); this.users = new Map(); this.lastStep = new Map(); }
  begin(account) { const secret = randomBytes(20); this.users.set(account, { secret, enabled: false, backup: new Set() }); return { secret: base32(secret), uri: `otpauth://totp/UniqueCombat:${account}?secret=${base32(secret)}&issuer=UniqueCombat` }; }
  confirm(account, code) { const u = this.users.get(account); if (!u || !this.check(account, code)) return null; u.enabled = true; u.backup = new Set(Array.from({ length: 8 }, () => randomBytes(5).toString('hex'))); return [...u.backup]; }
  required(account) { return !!this.users.get(account)?.enabled; }
  /** A code works once: the same 30-second step cannot be used twice, which stops replay of a code seen over a shoulder. */
  check(account, code) {
    const u = this.users.get(account); if (!u) return false; const c = String(code ?? '').trim(); if (u.backup.has(c)) { u.backup.delete(c); return true; }
    const step = Math.floor(this.now() / 30000); for (let d = -this.window; d <= this.window; d++) { const s = step + d, want = totp(u.secret, s * 30000); if (c.length === want.length && timingSafeEqual(Buffer.from(c), Buffer.from(want))) { if ((this.lastStep.get(account) ?? -1) >= s) return false; this.lastStep.set(account, s); return true; } } return false;
  }
  disable(account) { this.users.delete(account); }
}
