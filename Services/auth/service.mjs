// UNIQUE COMBAT identity service (Phase 15). Email/password with argon2id, provider linking, 15-minute Ed25519 access tokens, rotating device-bound refresh tokens with reuse detection.
// Persistence here is SQLite (node:sqlite) so the logic is testable without a server; Services/migrations/001_initial.sql is the PostgreSQL schema with the same tables and columns.
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { ApiError, fail } from '../shared/errors.mjs';
import { KeyRing, hashPassword, needsRehash, randomToken, safeEqual, sha256, signJwt, verifyJwt, verifyPassword } from '../shared/crypto.mjs';
import { emailProblem, normalizeEmail, passwordProblem, usernameProblem } from './filters.mjs';

export const PROVIDERS = ['google', 'apple', 'steam', 'epic'];
const DUMMY = hashPassword('dummy-password-for-timing');   // verified when an email is unknown, so unknown and wrong look the same
export class AuthService {
  constructor({ keys = KeyRing.generate(), now = Date.now, mailer = { send() {} }, providers = {}, db = new DatabaseSync(':memory:'), accessTtlSec = 900, refreshTtlSec = 30 * 86400, lockAfter = 5, lockSec = 900, iss = 'uc-auth', aud = 'uc', currentYear = () => new Date(now()).getUTCFullYear(), mfa = null } = {}) {
    Object.assign(this, { mfa, keys, now, mailer, providers, db, accessTtlSec, refreshTtlSec, lockAfter, lockSec, iss, aud, currentYear });
    this.db.exec(`CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY, email TEXT UNIQUE, email_verified INTEGER NOT NULL DEFAULT 0, pw_hash TEXT, username TEXT UNIQUE COLLATE NOCASE, birth_year INTEGER, consent TEXT NOT NULL DEFAULT 'not_needed', token_version INTEGER NOT NULL DEFAULT 0, failed INTEGER NOT NULL DEFAULT 0, locked_until INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS identities(provider TEXT NOT NULL, external_id TEXT NOT NULL, account TEXT NOT NULL REFERENCES accounts(id), PRIMARY KEY(provider, external_id), UNIQUE(account, provider));
      CREATE TABLE IF NOT EXISTS refresh_tokens(hash TEXT PRIMARY KEY, family TEXT NOT NULL, account TEXT NOT NULL REFERENCES accounts(id), device TEXT NOT NULL, used INTEGER NOT NULL DEFAULT 0, revoked INTEGER NOT NULL DEFAULT 0, expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS one_time(hash TEXT PRIMARY KEY, kind TEXT NOT NULL, account TEXT NOT NULL, expires INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0);`);
    this.ipHits = new Map();
  }
  q(sql, ...a) { return this.db.prepare(sql).get(...a); } run(sql, ...a) { return this.db.prepare(sql).run(...a); }
  rate(key, max, windowMs) { const t = this.now(), h = (this.ipHits.get(key) ?? []).filter((x) => t - x < windowMs); if (h.length >= max) { this.ipHits.set(key, h); fail(429, 'slow_down'); } h.push(t); this.ipHits.set(key, h); if (this.ipHits.size > 50000) this.ipHits.clear(); }
  /** Age gate: under 13 cannot make an account; 13 to 15 need a parent's consent before online play (hook: consent = 'pending' until grantConsent). */
  ageStatus(birthYear) {
    const age = this.currentYear() - birthYear;
    if (!Number.isInteger(birthYear) || birthYear < 1900 || age < 0) fail(400, 'bad_birth_year');
    if (age < 13) fail(403, 'too_young'); return age < 16 ? 'pending' : 'not_needed';
  }
  register({ email, password, username, birthYear }, ip = 'unknown') {
    this.rate(`reg:${ip}`, 10, 3600e3);
    const e = emailProblem(email) ?? passwordProblem(password) ?? usernameProblem(username); if (e) fail(400, e);
    const consent = this.ageStatus(birthYear), mail = normalizeEmail(email), id = randomUUID();
    if (this.q('SELECT 1 AS x FROM accounts WHERE email=?', mail)) { this.mailer.send({ kind: 'already_registered', to: mail }); return { ok: true }; }   // same answer whether or not the address exists
    if (this.q('SELECT 1 AS x FROM accounts WHERE username=?', username)) fail(409, 'username_taken');
    this.run('INSERT INTO accounts(id,email,pw_hash,username,birth_year,consent,created) VALUES(?,?,?,?,?,?,?)', id, mail, hashPassword(password), username, birthYear, consent, this.now());
    this.mailer.send({ kind: 'verify', to: mail, token: this.oneTime('verify', id, 86400) }); return { ok: true };
  }
  oneTime(kind, account, ttlSec) { const t = randomToken(24); this.run('INSERT INTO one_time VALUES(?,?,?,?,0)', sha256(t), kind, account, this.now() + ttlSec * 1000); return t; }
  useOneTime(token, kind) { const r = this.q('SELECT * FROM one_time WHERE hash=?', sha256(String(token))); if (!r || r.kind !== kind || r.used || r.expires < this.now()) fail(400, 'bad_link'); this.run('UPDATE one_time SET used=1 WHERE hash=?', r.hash); return r.account; }
  verifyEmail({ token }) { this.run('UPDATE accounts SET email_verified=1 WHERE id=?', this.useOneTime(token, 'verify')); return { ok: true }; }
  grantConsent({ token }) { this.run("UPDATE accounts SET consent='granted' WHERE id=?", this.useOneTime(token, 'consent')); return { ok: true }; }
  requestConsentLink(accountId, parentEmail) { this.mailer.send({ kind: 'consent', to: parentEmail, token: this.oneTime('consent', accountId, 7 * 86400) }); return { ok: true }; }
  requestReset({ email }, ip = 'unknown') { this.rate(`reset:${ip}`, 5, 3600e3); const a = this.q('SELECT id FROM accounts WHERE email=?', normalizeEmail(email)); if (a) this.mailer.send({ kind: 'reset', to: normalizeEmail(email), token: this.oneTime('reset', a.id, 3600) }); return { ok: true }; }
  resetPassword({ token, password }) { const p = passwordProblem(password); if (p) fail(400, p); const id = this.useOneTime(token, 'reset'); this.run('UPDATE accounts SET pw_hash=?, failed=0, locked_until=0 WHERE id=?', hashPassword(password), id); this.logoutEverywhere(id); return { ok: true }; }
  // ---- sessions
  issue(account, device, family = randomUUID()) {
    const a = this.q('SELECT * FROM accounts WHERE id=?', account), iat = Math.floor(this.now() / 1000);
    const access = signJwt(this.keys, { iss: this.iss, aud: this.aud, sub: account, fam: family, tv: a.token_version, ev: !!a.email_verified, online: a.consent !== 'pending', iat, exp: iat + this.accessTtlSec });
    const refresh = randomToken(32); this.run('INSERT INTO refresh_tokens VALUES(?,?,?,?,0,0,?)', sha256(refresh), family, account, device, this.now() + this.refreshTtlSec * 1000);
    return { accessToken: access, refreshToken: refresh, expiresIn: this.accessTtlSec };
  }
  login({ email, password, deviceId, otp }, ip = 'unknown') {
    this.rate(`login:${ip}`, 20, 60e3);
    if (typeof deviceId !== 'string' || deviceId.length < 8 || deviceId.length > 128) fail(400, 'bad_device');
    const a = this.q('SELECT * FROM accounts WHERE email=?', normalizeEmail(email ?? ''));
    if (!a) { verifyPassword(String(password), DUMMY); fail(401, 'bad_credentials'); }
    if (a.locked_until > this.now()) { fail(423, 'account_locked'); }
    if (!verifyPassword(String(password), a.pw_hash)) {
      const n = a.failed + 1; this.run('UPDATE accounts SET failed=?, locked_until=? WHERE id=?', n >= this.lockAfter ? 0 : n, n >= this.lockAfter ? this.now() + this.lockSec * 1000 : 0, a.id);
      fail(401, 'bad_credentials');
    }
    if (this.mfa?.required(a.id) && !this.mfa.check(a.id, otp)) fail(401, otp ? 'bad_otp' : 'mfa_required');   // password was right, so no lockout counting here
    this.run('UPDATE accounts SET failed=0, locked_until=0 WHERE id=?', a.id);
    if (needsRehash(a.pw_hash)) this.run('UPDATE accounts SET pw_hash=? WHERE id=?', hashPassword(password), a.id);
    return this.issue(a.id, deviceId);
  }
  /** Rotating refresh. A used token shown again means it was copied: the whole family is revoked. */
  refresh({ refreshToken, deviceId }) {
    const r = this.q('SELECT * FROM refresh_tokens WHERE hash=?', sha256(String(refreshToken ?? ''))); if (!r) fail(401, 'bad_refresh');
    if (r.revoked || r.expires < this.now()) fail(401, 'bad_refresh');
    if (!safeEqual(r.device, String(deviceId))) { this.run('UPDATE refresh_tokens SET revoked=1 WHERE family=?', r.family); fail(401, 'device_mismatch'); }
    if (r.used) { this.run('UPDATE refresh_tokens SET revoked=1 WHERE family=?', r.family); fail(401, 'reuse_detected'); }
    this.run('UPDATE refresh_tokens SET used=1 WHERE hash=?', r.hash);
    return this.issue(r.account, r.device, r.family);
  }
  logout({ refreshToken }) { const r = this.q('SELECT family FROM refresh_tokens WHERE hash=?', sha256(String(refreshToken ?? ''))); if (r) this.run('UPDATE refresh_tokens SET revoked=1 WHERE family=?', r.family); return { ok: true }; }
  logoutEverywhere(account) { this.run('UPDATE refresh_tokens SET revoked=1 WHERE account=?', account); this.run('UPDATE accounts SET token_version=token_version+1 WHERE id=?', account); return { ok: true }; }
  /** For other services: signature, expiry, audience and the account's token version (so logout-everywhere also ends live access tokens). */
  verifyAccess(token) {
    const c = verifyJwt(this.keys, token, { now: this.now, aud: this.aud, iss: this.iss }); const a = this.q('SELECT token_version FROM accounts WHERE id=?', c.sub);
    if (!a || a.token_version !== c.tv) fail(401, 'revoked_token'); return c;
  }
  // ---- provider identities
  async providerIdentity(provider, credential) {
    if (!PROVIDERS.includes(provider)) fail(400, 'bad_provider'); const v = this.providers[provider]; if (!v) fail(501, 'provider_not_configured');
    const id = await v(credential); if (!id || typeof id.externalId !== 'string' || !id.externalId) fail(401, 'provider_rejected'); return id;
  }
  async link(account, { provider, credential }) {
    const id = await this.providerIdentity(provider, credential), owner = this.q('SELECT account FROM identities WHERE provider=? AND external_id=?', provider, id.externalId);
    if (owner) fail(409, owner.account === account ? 'already_linked' : 'link_collision');
    if (this.q('SELECT 1 AS x FROM identities WHERE account=? AND provider=?', account, provider)) fail(409, 'provider_already_linked_to_account');
    this.run('INSERT INTO identities VALUES(?,?,?)', provider, id.externalId, account); return { ok: true };
  }
  unlink(account, { provider }) {
    const hasPw = this.q('SELECT pw_hash FROM accounts WHERE id=?', account).pw_hash, n = this.q('SELECT COUNT(*) AS n FROM identities WHERE account=?', account).n;
    if (!hasPw && n <= 1) fail(409, 'last_login_method'); this.run('DELETE FROM identities WHERE account=? AND provider=?', account, provider); return { ok: true };
  }
  async loginWithProvider({ provider, credential, deviceId, birthYear, username }) {
    const id = await this.providerIdentity(provider, credential); let row = this.q('SELECT account FROM identities WHERE provider=? AND external_id=?', provider, id.externalId);
    if (!row) {   // first sign-in through this provider makes an account (age gate and username rules apply)
      const e = usernameProblem(username); if (e) fail(400, e); const consent = this.ageStatus(birthYear); if (this.q('SELECT 1 AS x FROM accounts WHERE username=?', username)) fail(409, 'username_taken');
      const aid = randomUUID(); this.run('INSERT INTO accounts(id,username,birth_year,consent,created) VALUES(?,?,?,?,?)', aid, username, birthYear, consent, this.now()); this.run('INSERT INTO identities VALUES(?,?,?)', provider, id.externalId, aid); row = { account: aid };
    }
    return this.issue(row.account, deviceId);
  }
  /** Sessions of an account: one row per device family still valid. */
  devices(account) { return this.db.prepare('SELECT device, family, MAX(expires) AS expires FROM refresh_tokens WHERE account=? AND revoked=0 AND expires>? GROUP BY family').all(account, this.now()); }
  revokeDevice(account, family) { this.run('UPDATE refresh_tokens SET revoked=1 WHERE account=? AND family=?', account, family); return { ok: true }; }
  deleteAccount(account) { this.logoutEverywhere(account); this.run('DELETE FROM identities WHERE account=?', account); this.run('UPDATE accounts SET email=NULL, pw_hash=NULL, username=?, birth_year=NULL WHERE id=?', `deleted-${account.slice(0, 8)}`, account); return { ok: true }; }
}
