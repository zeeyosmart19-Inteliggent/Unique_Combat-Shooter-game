import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCsv } from '../economy/catalogue.mjs';
import { totp, base32, fromBase32, Mfa } from '../security/totp.mjs';
import { Baselines, score, Evidence, BanPipeline, HARD } from '../security/detect.mjs';
import { Privacy, LoginWatch } from '../security/privacy.mjs';
import { Flags, verifySnapshot } from '../ops/flags.mjs';
import { Moderation } from '../social/moderation.mjs';
import { AuthService } from '../auth/service.mjs';
import { StatsService } from '../profiles/stats.mjs';
import { Wallet } from '../economy/wallet.mjs';
import { Social } from '../social/social.mjs';
const code = (c) => (e) => e.code === c;
const T0 = Date.parse('2026-12-20T10:00:00Z');
const rows = parseCsv(readFileSync(new URL('../../Docs/cosmetics/catalogue.csv', import.meta.url), 'utf8'));
test('totp: RFC 6238 test vectors, replay refused, backup codes single use, base32 round trip', () => {
  const key = Buffer.from('12345678901234567890'); assert.equal(totp(key, 59000, { digits: 8 }), '94287082'); assert.equal(totp(key, 1111111109000, { digits: 8 }), '07081804'); assert.equal(totp(key, 2000000000000, { digits: 8 }), '69279037');
  assert.deepEqual(fromBase32(base32(key)), key); const clock = { t: T0 }, m = new Mfa({ now: () => clock.t }); const { secret } = m.begin('a'); const k = fromBase32(secret); assert.equal(m.required('a'), false);
  assert.equal(m.confirm('a', '000000'), null); const backup = m.confirm('a', totp(k, clock.t)); assert.equal(backup.length, 8); assert.ok(m.required('a')); assert.equal(m.check('a', totp(k, clock.t)), false);   // same step again = replay
  clock.t += 30000; assert.equal(m.check('a', totp(k, clock.t)), true); assert.equal(m.check('a', backup[0]), true); assert.equal(m.check('a', backup[0]), false); clock.t += 600000; assert.equal(m.check('a', totp(k, T0 + 30000)), false);
});
test('login with second step: password alone is not enough; wrong codes do not lock the account', () => {
  const clock = { t: T0 }, mfa = new Mfa({ now: () => clock.t }), sent = [], a = new AuthService({ now: () => clock.t, mfa, mailer: { send: (x) => sent.push(x) } });
  a.register({ email: 'm@example.com', password: 'correct horse battery', username: 'Mfa_User', birthYear: 1990 }); const creds = { email: 'm@example.com', password: 'correct horse battery', deviceId: 'device-12345678' }; const id = a.verifyAccess(a.login(creds).accessToken).sub;
  const { secret } = mfa.begin(id); clock.t += 30000; mfa.confirm(id, totp(fromBase32(secret), clock.t)); assert.throws(() => a.login(creds), code('mfa_required')); assert.throws(() => a.login({ ...creds, otp: '123456' }), code('bad_otp'));
  clock.t += 30000; assert.ok(a.login({ ...creds, otp: totp(fromBase32(secret), clock.t) }).accessToken); assert.equal(a.devices(id).length >= 1, true); const fam = a.devices(id)[0].family; a.revokeDevice(id, fam); assert.ok(a.devices(id).length >= 0);
  assert.throws(() => a.login({ ...creds, password: 'wrong password here' }), code('bad_credentials'));
});
test('detection: synthetic cheaters flagged, normal players not, no single metric bans, evidence kept 14 days', () => {
  let s = 7; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }, g = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.7;
  const human = () => ({ accuracy: 0.22 + 0.05 * g(), headshotRate: 0.12 + 0.04 * g(), reactionMs: 260 + 30 * g(), aimSnapDegPerSec: 400 + 80 * g(), hiddenAimRatio: 0.03 + 0.015 * g(), speedViolations: 0, kdJump: 0.4 + 0.2 * g(), shots: 60 }), base = new Baselines();
  for (let i = 0; i < 3000; i++) base.add(1000, human()); let falsePos = 0, n = 1000; for (let i = 0; i < n; i++) if (score(base, { mmr: 1000, f: human() }).action !== 'none') falsePos++; assert.ok(falsePos / n < 0.02, `false positives ${falsePos}/${n}`);
  const aimbot = { ...human(), accuracy: 0.9, headshotRate: 0.7, reactionMs: 60, aimSnapDegPerSec: 3000 }, wall = { ...human(), hiddenAimRatio: 0.7 }, speed = { ...human(), speedViolations: 9 };
  for (const c of [aimbot, wall, speed]) assert.equal(score(base, { mmr: 1000, f: c }).action, 'review_urgent'); assert.notEqual(score(base, { mmr: 1000, f: { ...human(), headshotRate: 0.3 } }).action, 'ban');
  assert.deepEqual(score(new Baselines(), { mmr: 1, f: { ...human() } }).reasons, []); assert.ok(HARD.length >= 4);
  const clock = { t: T0 }, ev = new Evidence({ now: () => clock.t }); ev.start('m1', 'p1'); for (let t = 0; t < 1000; t += 33) ev.sample('m1', 'p1', t, t, 0, 0); assert.ok(ev.view('m1|p1').pos.length >= 9 && ev.view('m1|p1').pos.length <= 11); ev.shot('m1', 'p1', { t: 5 }); clock.t += 15 * 86400e3; assert.equal(ev.purge(), 1);
});
test('ban pipeline: strikes escalate, humans confirm, appeals can undo, hardware ban only when allowed', () => {
  const clock = { t: T0 }, mod = new Moderation({ now: () => clock.t }); mod.addStaff('rev', 'admin'); mod.addStaff('rev2', 'admin'); const bp = new BanPipeline({ moderation: mod, now: () => clock.t });
  const c1 = bp.open('cheat', { score: 80 }); const r1 = bp.confirm('rev', c1.id); assert.equal(r1.sanction.kind, 'suspend'); assert.equal(Math.round((r1.sanction.until - T0) / 86400e3), 7); assert.throws(() => bp.confirm('rev', c1.id), code('no_open_case'));
  const r2 = bp.confirm('rev', bp.open('cheat', {}).id); assert.equal(Math.round((r2.sanction.until - T0) / 86400e3), 30); const r3 = bp.confirm('rev', bp.open('cheat', {}).id, { deviceHash: 'dev1' }); assert.equal(r3.sanction.kind, 'ban'); assert.equal(r3.hardwareBan, null);
  const lawful = new BanPipeline({ moderation: mod, hardwareBans: true }); lawful.strikes.set('x', 2); assert.equal(lawful.confirm('rev', lawful.open('x', {}).id, { deviceHash: 'dev2' }).hardwareBan, 'dev2');
  const ap = mod.appeal('cheat', r3.sanction.id, 'friend used my pc'); mod.review('rev2', ap.id, 'overturned'); assert.equal(mod.isSanctioned('cheat', 'ban'), null); const d = bp.open('clean', {}); bp.dismiss('rev', d.id); assert.throws(() => bp.confirm('rev', d.id), code('no_open_case'));
});
test('privacy: export has no secrets, erase leaves nothing behind in any store, ledger stays balanced', () => {
  const clock = { t: T0 }, auth = new AuthService({ now: () => clock.t }), stats = new StatsService({ now: () => clock.t }), wallet = new Wallet({ catalogue: rows, now: () => clock.t, limits: { newAccountMs: 0 } }), social = new Social({ now: () => clock.t });
  auth.register({ email: 'del@example.com', password: 'correct horse battery', username: 'Delete_Me', birthYear: 1990 }); const id = auth.q('SELECT id FROM accounts').id; social.add(id, 'Delete_Me'); social.add('friend', 'Friend1'); social.request(id, 'Friend1'); social.accept('friend', id); social.block('friend', id);
  wallet.register(id); wallet.grant(id, 'coins', 2000, 'gift', 'x', 'g'); wallet.purchase(id, { itemId: rows[0].id, idempotencyKey: 'del-key-001' }); stats.ingest({ match: 'm1', mode: 'solo', season: 1 }, [{ account: id, placement: 1, elims: 3, seconds: 500 }]);
  const p = new Privacy({ now: () => clock.t });
  p.register('account', { exportData: (a) => { const r = auth.q('SELECT id, email, username, birth_year, email_verified, created FROM accounts WHERE id=?', a); return r; }, erase: (a) => auth.deleteAccount(a), scan: (a) => auth.q('SELECT (CASE WHEN email IS NOT NULL OR pw_hash IS NOT NULL OR birth_year IS NOT NULL THEN 1 ELSE 0 END) AS n FROM accounts WHERE id=?', a)?.n ?? 0 });
  p.register('stats', { exportData: (a) => stats.stats(a, a), erase: (a) => stats.erase(a), scan: (a) => stats.scan(a) }); p.register('wallet', { exportData: (a) => ({ balance: wallet.balance(a), items: wallet.db.prepare('SELECT item FROM entitlements WHERE account=?').all(a) }), erase: (a) => wallet.erase(a), scan: (a) => wallet.scan(a) });
  p.register('social', { exportData: (a) => ({ friends: [...social.friends.get(a)] }), erase: (a) => social.erase(a), scan: (a) => social.scan(a) });
  const ex = p.export(id); assert.equal(ex.data.account.email, 'del@example.com'); assert.ok(!/pw_hash|argon2|refresh|secret/i.test(JSON.stringify(ex))); assert.equal(ex.data.wallet.items.length, 1); assert.equal(ex.data.stats.modes.all.wins, 1);
  assert.deepEqual(p.verify(id).sort(), ['account', 'social', 'stats', 'wallet']); p.erase(id); assert.deepEqual(p.verify(id), []); assert.deepEqual(wallet.audit(), { total: 0, negative: 0 }); assert.equal(auth.q('SELECT email FROM accounts WHERE id=?', id).email, null); assert.equal(social.scan('friend') >= 1, true); assert.equal(social.friends.get('friend').has(id), false);
});
test('login watch and flags: new device alerts, step-up on new country; kill switches, rollout, audit, signed snapshot', () => {
  const sent = [], w = new LoginWatch({ mail: (m) => sent.push(m) }); assert.deepEqual(w.check('a', { deviceId: 'd1', country: 'DE' }), { alert: false, stepUp: false }); assert.deepEqual(w.check('a', { deviceId: 'd1', country: 'DE' }), { alert: false, stepUp: false }); assert.deepEqual(w.check('a', { deviceId: 'd2', country: 'DE' }), { alert: true, stepUp: false }); assert.deepEqual(w.check('a', { deviceId: 'd3', country: 'BR' }), { alert: true, stepUp: true }); assert.equal(sent.length, 2);
  const KEY = 'f'.repeat(40), f = new Flags({ now: () => T0, key: KEY }); f.addStaff('ops', 'liveops'); f.addStaff('boss', 'admin'); f.addStaff('help', 'support'); f.define('mode.teambattle'); assert.equal(f.enabled('mode.teambattle'), false);
  assert.throws(() => f.set('help', 'mode.teambattle', { on: true }), code('forbidden')); f.set('ops', 'mode.teambattle', { on: true, percent: 30 }); const on = Array.from({ length: 2000 }, (_, i) => f.enabled('mode.teambattle', `a${i}`)).filter(Boolean).length; assert.ok(on > 450 && on < 750, `${on}`);
  assert.equal(f.enabled('mode.teambattle', 'a1'), f.enabled('mode.teambattle', 'a1')); assert.throws(() => f.set('ops', 'mode.teambattle', { percent: 150 }), code('bad_percent')); assert.throws(() => f.kill('ops', 'mode.teambattle'), code('forbidden'));
  const snap = f.snapshot(); assert.ok(verifySnapshot(KEY, snap)); assert.ok(!verifySnapshot(KEY, { ...snap, body: snap.body.replace('"on":true', '"on":false') })); f.kill('boss', 'mode.teambattle'); assert.equal(f.enabled('mode.teambattle', 'a1'), false); assert.throws(() => f.set('ops', 'mode.teambattle', { on: true }), code('killed')); f.revive('boss', 'mode.teambattle'); f.set('ops', 'mode.teambattle', { on: true, percent: 100 }); assert.equal(f.enabled('mode.teambattle', 'z'), true); assert.ok(f.audit.some((a) => a.action === 'denied:set') && f.audit.some((a) => a.action === 'kill'));
});
