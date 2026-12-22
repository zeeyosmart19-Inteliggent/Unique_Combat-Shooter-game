import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AuthService } from '../auth/service.mjs';
import { KeyRing, hashPassword, needsRehash, signJwt, verifyJwt, verifyPassword } from '../shared/crypto.mjs';
import { usernameProblem, passwordProblem, normalizeName } from '../auth/filters.mjs';
import { makeLogger, redact } from '../shared/log.mjs';
import { loadConfig } from '../shared/config.mjs';
import { validate } from '../shared/schema.mjs';
const code = (c) => (e) => e.code === c;
const NOW = Date.parse('2026-12-20T10:00:00Z');
function setup(o = {}) { const clock = { t: NOW }, sent = []; const svc = new AuthService({ now: () => clock.t, mailer: { send: (m) => sent.push(m) }, ...o }); return { svc, clock, sent }; }
const DEV = 'device-aaaaaaaa';
function signup(svc, sent, name = 'Nova', email = 'nova@example.com') { svc.register({ email, password: 'correct horse battery', username: name, birthYear: 1995 }); return sent.at(-1); }

test('argon2id: hash verifies, wrong password does not, PHC format, salts differ', () => {
  const h = hashPassword('s3cret-passphrase'); assert.match(h, /^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
  assert.ok(verifyPassword('s3cret-passphrase', h)); assert.ok(!verifyPassword('s3cret-passphrasf', h)); assert.notEqual(h, hashPassword('s3cret-passphrase'));
  assert.ok(!verifyPassword('x', 'not-a-hash')); assert.ok(!verifyPassword('x', undefined)); assert.equal(needsRehash(h), false); assert.equal(needsRehash('$argon2id$v=19$m=4096,t=1,p=1$aa$bb'), true);
});
test('jwt: EdDSA, expiry, tampering, alg confusion, key rotation keeps old tokens valid until retired', () => {
  const ring = KeyRing.generate(), now = () => NOW, claims = { sub: 'a', aud: 'uc', iss: 'x', exp: NOW / 1000 + 60 };
  const t = signJwt(ring, claims); assert.equal(verifyJwt(ring, t, { now, aud: 'uc' }).sub, 'a');
  assert.throws(() => verifyJwt(ring, t, { now: () => NOW + 61000 }), code('expired_token'));
  const [h, p, s] = t.split('.'); const forged = Buffer.from(JSON.stringify({ ...claims, sub: 'admin' })).toString('base64url');
  assert.throws(() => verifyJwt(ring, `${h}.${forged}.${s}`, { now }), code('bad_token'));
  const none = Buffer.from(JSON.stringify({ alg: 'none', kid: 'x' })).toString('base64url'); assert.throws(() => verifyJwt(ring, `${none}.${p}.`, { now }), code('bad_token'));
  const hs = Buffer.from(JSON.stringify({ alg: 'HS256', kid: JSON.parse(Buffer.from(h, 'base64url')).kid })).toString('base64url'); assert.throws(() => verifyJwt(ring, `${hs}.${p}.${s}`, { now }), code('bad_token'));
  assert.throws(() => verifyJwt(ring, t, { now, aud: 'other' }), code('bad_token')); assert.throws(() => verifyJwt(ring, 'a.b', { now }), code('bad_token'));
  const old = ring.active; ring.rotate(); assert.equal(verifyJwt(ring, t, { now }).sub, 'a'); const t2 = signJwt(ring, claims); assert.notEqual(JSON.parse(Buffer.from(t2.split('.')[0], 'base64url')).kid, old);
  ring.retire(old); assert.throws(() => verifyJwt(ring, t, { now }), code('bad_token')); assert.throws(() => ring.retire(ring.active));
  assert.equal(ring.publicJwks().length, 1); assert.ok(!JSON.stringify(ring.publicJwks()).includes('"d"'));
});
test('register: filters, age gate, enumeration-safe answer, verification flow', () => {
  const { svc, sent } = setup();
  assert.throws(() => svc.register({ email: 'bad', password: 'correct horse battery', username: 'Nova', birthYear: 1990 }), code('bad_email'));
  assert.throws(() => svc.register({ email: 'a@example.com', password: 'short', username: 'Nova', birthYear: 1990 }), code('bad_password'));
  assert.throws(() => svc.register({ email: 'a@example.com', password: 'password1234', username: 'Nova', birthYear: 1990 }), code('weak_password'));
  assert.throws(() => svc.register({ email: 'a@example.com', password: 'correct horse battery', username: 'Adm1n', birthYear: 1990 }), code('username_not_allowed'));
  assert.throws(() => svc.register({ email: 'a@example.com', password: 'correct horse battery', username: 'Nova', birthYear: 2020 }), code('too_young'));
  assert.throws(() => svc.register({ email: 'a@example.com', password: 'correct horse battery', username: 'Nova', birthYear: 2200 }), code('bad_birth_year'));
  const m = signup(svc, sent); assert.equal(m.kind, 'verify');
  assert.deepEqual(svc.register({ email: 'NOVA@example.com', password: 'correct horse battery', username: 'Other', birthYear: 1990 }), { ok: true }); assert.equal(sent.at(-1).kind, 'already_registered');
  assert.throws(() => svc.register({ email: 'b@example.com', password: 'correct horse battery', username: 'nova', birthYear: 1990 }), code('username_taken'));
  assert.equal(svc.login({ email: 'nova@example.com', password: 'correct horse battery', deviceId: DEV }).expiresIn, 900);
  assert.equal(svc.verifyAccess(svc.login({ email: 'nova@example.com', password: 'correct horse battery', deviceId: DEV }).accessToken).ev, false);
  svc.verifyEmail({ token: m.token }); assert.equal(svc.verifyAccess(svc.login({ email: 'nova@example.com', password: 'correct horse battery', deviceId: DEV }).accessToken).ev, true);
  assert.throws(() => svc.verifyEmail({ token: m.token }), code('bad_link'));   // single use
  assert.equal(usernameProblem('Nova_7'), null); assert.equal(normalizeName('N1gg_er'), 'nigger'); assert.equal(usernameProblem('N1gg_er'), 'username_not_allowed'); assert.equal(passwordProblem('aaaaaaaaaaaa'), 'weak_password');
});
test('parental consent: 13 to 15 cannot go online until a parent approves', () => {
  const { svc, sent } = setup(); svc.register({ email: 'kid@example.com', password: 'correct horse battery', username: 'Kiddo', birthYear: 2012 });
  const c = () => svc.verifyAccess(svc.login({ email: 'kid@example.com', password: 'correct horse battery', deviceId: DEV }).accessToken);
  assert.equal(c().online, false); const id = c().sub; svc.requestConsentLink(id, 'parent@example.com'); const link = sent.at(-1); assert.equal(link.kind, 'consent'); svc.grantConsent({ token: link.token }); assert.equal(c().online, true);
});
test('brute force: lockout after 5 failures, right password refused while locked, unlocks later; per-IP rate limit', () => {
  const { svc, clock, sent } = setup(); signup(svc, sent);
  for (let i = 0; i < 5; i++) assert.throws(() => svc.login({ email: 'nova@example.com', password: `wrong-guess-${i}`, deviceId: DEV }, '1.1.1.1'), code('bad_credentials'));
  assert.throws(() => svc.login({ email: 'nova@example.com', password: 'correct horse battery', deviceId: DEV }, '1.1.1.1'), code('account_locked'));
  clock.t += 901e3; assert.ok(svc.login({ email: 'nova@example.com', password: 'correct horse battery', deviceId: DEV }, '1.1.1.1').accessToken);
  assert.throws(() => svc.login({ email: 'nobody@example.com', password: 'whatever-it-is', deviceId: DEV }), code('bad_credentials'));   // unknown looks like wrong
  let limited = false; for (let i = 0; i < 30; i++) { try { svc.login({ email: 'nobody@example.com', password: 'x', deviceId: DEV }, '9.9.9.9'); } catch (e) { if (e.code === 'slow_down') limited = true; } } assert.ok(limited);
});
test('token theft and replay: rotation, reuse detection kills the family, device binding, logout everywhere', () => {
  const { svc, clock, sent } = setup(); signup(svc, sent); const s1 = svc.login({ email: 'nova@example.com', password: 'correct horse battery', deviceId: DEV });
  const s2 = svc.refresh({ refreshToken: s1.refreshToken, deviceId: DEV }); assert.notEqual(s2.refreshToken, s1.refreshToken);
  assert.throws(() => svc.refresh({ refreshToken: s1.refreshToken, deviceId: DEV }), code('reuse_detected'));   // the thief or the owner replayed an old token
  assert.throws(() => svc.refresh({ refreshToken: s2.refreshToken, deviceId: DEV }), code('bad_refresh'));      // and now the whole family is dead
  const t1 = svc.login({ email: 'nova@example.com', password: 'correct horse battery', deviceId: DEV });
  assert.throws(() => svc.refresh({ refreshToken: t1.refreshToken, deviceId: 'another-device-id' }), code('device_mismatch')); assert.throws(() => svc.refresh({ refreshToken: t1.refreshToken, deviceId: DEV }), code('bad_refresh'));
  assert.throws(() => svc.refresh({ refreshToken: 'nonsense', deviceId: DEV }), code('bad_refresh')); assert.throws(() => svc.refresh({}), code('bad_refresh'));
  const u1 = svc.login({ email: 'nova@example.com', password: 'correct horse battery', deviceId: DEV }), u2 = svc.login({ email: 'nova@example.com', password: 'correct horse battery', deviceId: 'second-device-id' });
  const who = svc.verifyAccess(u1.accessToken).sub; svc.logoutEverywhere(who);
  assert.throws(() => svc.verifyAccess(u1.accessToken), code('revoked_token')); assert.throws(() => svc.verifyAccess(u2.accessToken), code('revoked_token')); assert.throws(() => svc.refresh({ refreshToken: u2.refreshToken, deviceId: 'second-device-id' }), code('bad_refresh'));
  const v = svc.login({ email: 'nova@example.com', password: 'correct horse battery', deviceId: DEV }); clock.t += 901e3; assert.throws(() => svc.verifyAccess(v.accessToken), code('expired_token'));
  const w = svc.login({ email: 'nova@example.com', password: 'correct horse battery', deviceId: DEV }); svc.logout({ refreshToken: w.refreshToken }); assert.throws(() => svc.refresh({ refreshToken: w.refreshToken, deviceId: DEV }), code('bad_refresh'));
});
test('password reset: same answer for unknown email, single-use link, ends every session', () => {
  const { svc, sent } = setup(); const m = signup(svc, sent); const s = svc.login({ email: 'nova@example.com', password: 'correct horse battery', deviceId: DEV });
  assert.deepEqual(svc.requestReset({ email: 'ghost@example.com' }), { ok: true }); assert.equal(sent.at(-1), m);
  svc.requestReset({ email: 'nova@example.com' }); const r = sent.at(-1); assert.equal(r.kind, 'reset');
  assert.throws(() => svc.resetPassword({ token: r.token, password: 'short' }), code('bad_password')); svc.resetPassword({ token: r.token, password: 'a brand new passphrase' });
  assert.throws(() => svc.resetPassword({ token: r.token, password: 'another new passphrase' }), code('bad_link')); assert.throws(() => svc.refresh({ refreshToken: s.refreshToken, deviceId: DEV }), code('bad_refresh'));
  assert.ok(svc.login({ email: 'nova@example.com', password: 'a brand new passphrase', deviceId: DEV }).accessToken);
});
test('provider linking: collisions, double links, last login method, first sign-in creates an account', async () => {
  const ids = { 'tok-a': 'google-111', 'tok-b': 'google-222', 'tok-steam': 'steam-9' }; const verify = async (c) => (ids[c] ? { externalId: ids[c] } : null);
  const { svc, sent } = setup({ providers: { google: verify, steam: verify } }); signup(svc, sent, 'Nova', 'n@example.com'); signup(svc, sent, 'Rival', 'r@example.com');
  const a = svc.verifyAccess(svc.login({ email: 'n@example.com', password: 'correct horse battery', deviceId: DEV }).accessToken).sub, b = svc.verifyAccess(svc.login({ email: 'r@example.com', password: 'correct horse battery', deviceId: DEV }).accessToken).sub;
  assert.deepEqual(await svc.link(a, { provider: 'google', credential: 'tok-a' }), { ok: true });
  await assert.rejects(svc.link(b, { provider: 'google', credential: 'tok-a' }), code('link_collision')); await assert.rejects(svc.link(a, { provider: 'google', credential: 'tok-a' }), code('already_linked'));
  await assert.rejects(svc.link(a, { provider: 'google', credential: 'tok-b' }), code('provider_already_linked_to_account')); await assert.rejects(svc.link(a, { provider: 'google', credential: 'bad' }), code('provider_rejected'));
  await assert.rejects(svc.link(a, { provider: 'apple', credential: 'x' }), code('provider_not_configured')); await assert.rejects(svc.link(a, { provider: 'myspace', credential: 'x' }), code('bad_provider'));
  const s = await svc.loginWithProvider({ provider: 'steam', credential: 'tok-steam', deviceId: DEV, birthYear: 1990, username: 'SteamKid' }); const sid = svc.verifyAccess(s.accessToken).sub;
  assert.throws(() => svc.unlink(sid, { provider: 'steam' }), code('last_login_method')); const again = await svc.loginWithProvider({ provider: 'steam', credential: 'tok-steam', deviceId: DEV }); assert.equal(svc.verifyAccess(again.accessToken).sub, sid);
  assert.deepEqual(svc.unlink(a, { provider: 'google' }), { ok: true });
  await assert.rejects(svc.loginWithProvider({ provider: 'google', credential: 'tok-b', deviceId: DEV, birthYear: 2020, username: 'Tiny' }), code('too_young'));
});
test('logs never carry tokens, passwords or emails', () => {
  const lines = []; const log = makeLogger('auth', { out: (s) => lines.push(s) });
  log.info('login for nova@example.com', { password: 'hunter2hunter2', refreshToken: 'abc', headers: { authorization: 'Bearer xyz' }, nested: { note: 'sent eyJhbGciOiJFZERTQSJ9.eyJzdWIiOiJhIn0AAAAA.c2lnbmF0dXJlAAAA' }, ok: 1 });
  const s = lines[0]; assert.ok(!/nova@example|hunter2|abc|xyz|eyJ/.test(s)); assert.ok(s.includes('"ok":1')); assert.deepEqual(redact({ a: [{ email: 'x@y.zz' }] }), { a: [{ email: '[redacted]' }] });
});
test('config and schema validation', () => {
  const spec = { PORT: { type: 'int', default: 8080, min: 1, max: 65535 }, TOKEN_KEY: { minLength: 16 }, MODE: { oneOf: ['a', 'b'], default: 'a' } };
  assert.deepEqual(loadConfig({ TOKEN_KEY: 'x'.repeat(16) }, spec), { PORT: 8080, MODE: 'a', TOKEN_KEY: 'x'.repeat(16) });
  assert.throws(() => loadConfig({ PORT: 'abc' }, spec), /PORT must be an integer[\s\S]*TOKEN_KEY is required/); assert.throws(() => loadConfig({ TOKEN_KEY: 'short' }, spec), /TOKEN_KEY/);
  const sch = { type: 'object', required: ['n'], additionalProperties: false, properties: { n: { type: 'integer', minimum: 1, maximum: 5 }, s: { type: 'string', pattern: '^[a-z]+$', maxLength: 5 }, a: { type: 'array', maxItems: 2, items: { type: 'string' } } } };
  assert.ok(validate(sch, { n: 2, s: 'abc', a: ['x'] })); for (const bad of [{}, { n: 9 }, { n: 1.5 }, { n: 1, s: 'ABC' }, { n: 1, s: 'abcdef' }, { n: 1, z: 1 }, { n: 1, a: [1] }, { n: 1, a: ['a', 'b', 'c'] }, [], null, { n: NaN }]) assert.throws(() => validate(sch, bad), code('invalid_request'));
});
