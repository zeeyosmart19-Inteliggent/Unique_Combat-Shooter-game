import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Matchmaker, DEFAULTS } from '../matchmaking/matchmaker.mjs';
import { LocalAllocator, AgonesAllocator, CostGuard, Lifecycle } from '../allocator/allocator.mjs';
import { signJoinTicket, verifyJoinTicket, deriveMatchKey } from '../tickets/tickets.mjs';
import { ResultsService, signResult, idempotencyKey } from '../results/results.mjs';
const code = (c) => (e) => e.code === c;
const SECRET = 'm'.repeat(40), T0 = Date.parse('2026-12-20T10:00:00Z');
const R = { eu: 30, us: 120 };
function setup(cfg = {}, servers = [{ host: '10.0.0.1', port: 7777, region: 'eu' }, { host: '10.0.0.2', port: 7777, region: 'eu' }]) {
  const clock = { t: T0 }, alloc = new LocalAllocator(servers); const mm = new Matchmaker({ allocator: alloc, secret: SECRET, now: () => clock.t, cfg }); return { clock, alloc, mm };
}
let n = 0; const solo = (mm, o = {}) => mm.enqueue({ players: [`p${++n}`], mode: 'solo', platform: 'pc', mmr: 1000, regions: R, ...o });
test('no fake players: below the minimum nothing starts, however long they wait (until the hard timeout)', async () => {
  const { clock, mm } = setup({ minPlayers: 10 }); for (let i = 0; i < 9; i++) solo(mm); clock.t += 300e3; assert.equal((await mm.tick()).length, 0);
  assert.equal(mm.status('p' + (n - 3)).state, 'queued'); assert.equal(mm.status('p' + (n - 3)).poolPlayers, 9);
  clock.t += 400e3; await mm.tick(); assert.equal(mm.status('p' + (n - 3)).state, 'no_match');   // after 10 minutes they are told honestly
});
test('starts when full at once, or at the soft timeout with the minimum; partial pools do not start early', async () => {
  const { clock, mm } = setup({ minPlayers: 10, maxPlayers: 20 }); for (let i = 0; i < 12; i++) solo(mm); assert.equal((await mm.tick()).length, 0); clock.t += 61e3; const m = await mm.tick(); assert.equal(m.length, 1); assert.equal(m[0].players, 12);
  const { mm: b } = setup({ minPlayers: 10, maxPlayers: 20 }, [{ host: 'h', port: 1 }]); for (let i = 0; i < 20; i++) solo(b); assert.equal((await b.tick()).length, 1);
});
test('skill window: 1000 apart needs 17 steps', async () => {
  const { clock, mm } = setup({ minPlayers: 2, softTimeoutMs: 0 }); solo(mm, { mmr: 500 }); solo(mm, { mmr: 1500 }); clock.t += 16 * 10e3; assert.equal((await mm.tick()).length, 0); clock.t += 10e3; assert.equal((await mm.tick()).length, 1);
});
test('parties stay together, are never over the mode size, and one player is never in two tickets', async () => {
  const { clock, mm } = setup({ minPlayers: 4, softTimeoutMs: 0 }); mm.enqueue({ players: ['a', 'b'], mode: 'duo', platform: 'pc', mmr: 1000, regions: R }); mm.enqueue({ players: ['c', 'd'], mode: 'duo', platform: 'pc', mmr: 1000, regions: R }); mm.enqueue({ players: ['e'], mode: 'duo', platform: 'pc', mmr: 1000, regions: R });
  assert.throws(() => mm.enqueue({ players: ['a'], mode: 'duo', platform: 'pc', mmr: 1, regions: R }), code('already_queued')); assert.throws(() => mm.enqueue({ players: ['x', 'y', 'z'], mode: 'duo', platform: 'pc', mmr: 1, regions: R }), code('bad_party')); assert.throws(() => mm.enqueue({ players: ['q', 'q'], mode: 'duo', platform: 'pc', mmr: 1, regions: R }), code('bad_party'));
  const [m] = await mm.tick(); assert.ok(m); assert.deepEqual(m.parties.map((p) => p.players), [['a', 'b'], ['c', 'd'], ['e']]);
  assert.equal(mm.status('a').matchId, mm.status('b').matchId); assert.notEqual(mm.status('a').joinTicket, mm.status('b').joinTicket);
});
test('crossplay pools: opted-out players only meet their own platform; opted-in meet everyone', async () => {
  const { mm } = setup({ minPlayers: 2, softTimeoutMs: 0 }, [{ host: 'h', port: 1 }, { host: 'h2', port: 1 }]);
  for (const p of ['pc', 'pc', 'console', 'console']) solo(mm, { platform: p, crossplay: false }); const first = await mm.tick(); assert.equal(first.length, 2); assert.deepEqual(first.map((x) => x.players).sort(), [2, 2]);
  const { mm: c } = setup({ minPlayers: 4, softTimeoutMs: 0 }); for (const p of ['pc', 'console', 'mobile', 'pc']) solo(c, { platform: p, crossplay: true }); assert.equal((await c.tick())[0].players, 4);
});
test('region by ping; a far region is used only after waiting; an unknown region has no capacity and players stay queued', async () => {
  const { clock, mm } = setup({ minPlayers: 2, softTimeoutMs: 0 }, [{ host: 'us1', port: 1, region: 'us' }]);
  solo(mm, { regions: { eu: 30, us: 180 } }); solo(mm, { regions: { eu: 40, us: 190 } }); assert.equal((await mm.tick()).length, 0); assert.equal(mm.metrics.allocFail, 1);   // eu has no server
  clock.t += 31e3; assert.equal((await mm.tick()).length, 1);   // after 30 s the 180 ms region is allowed
  assert.throws(() => solo(mm, { regions: { eu: 900 } }), code('no_region_in_range')); assert.throws(() => solo(mm, { mode: 'trio' }), code('bad_mode')); assert.throws(() => solo(mm, { mmr: NaN }), code('bad_mmr')); assert.throws(() => solo(mm, { platform: 'toaster' }), code('bad_platform'));
});
test('allocation failure keeps tickets and their wait time; metrics text is well formed', async () => {
  const { clock, mm } = setup({ minPlayers: 2, softTimeoutMs: 0 }, []); const a = solo(mm), b = solo(mm); clock.t += 5000; assert.equal((await mm.tick()).length, 0); assert.equal(mm.status('p' + (n - 1)).waitedMs, 5000);
  const text = mm.metricsText(); assert.match(text, /uc_mm_queue_players\{mode="solo",pool="cross"\} 2/); assert.match(text, /uc_mm_alloc_failures_total 2/); assert.ok(!/p\d+/.test(text)); assert.ok(a && b);
  mm.cancel('p' + (n - 1)); assert.equal(mm.status('p' + (n - 1)).state, 'idle');
});
test('join tickets: valid, wrong match, expired, tampered, duplicate, wrong key', () => {
  const key = deriveMatchKey(SECRET, 'match-1'), now = () => T0, seen = new Set(); const t = signJoinTicket({ matchKey: key, matchId: 'match-1', playerId: 'p1', team: 3, now });
  assert.deepEqual({ ...verifyJoinTicket(t, { matchKey: key, matchId: 'match-1', now, seen }), jti: 0 }, { playerId: 'p1', team: 3, jti: 0 });
  assert.throws(() => verifyJoinTicket(t, { matchKey: key, matchId: 'match-1', now, seen }), code('duplicate_ticket'));
  assert.throws(() => verifyJoinTicket(signJoinTicket({ matchKey: key, matchId: 'match-1', playerId: 'p1', now }), { matchKey: key, matchId: 'match-2', now }), code('wrong_match'));
  assert.throws(() => verifyJoinTicket(signJoinTicket({ matchKey: key, matchId: 'match-1', playerId: 'p1', now }), { matchKey: key, matchId: 'match-1', now: () => T0 + 121e3 }), code('expired_ticket'));
  const t2 = signJoinTicket({ matchKey: key, matchId: 'match-1', playerId: 'p1', now }), [h, p, s] = t2.split('.'); const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(p, 'base64url')), pid: 'admin' })).toString('base64url');
  assert.throws(() => verifyJoinTicket(`${h}.${forged}.${s}`, { matchKey: key, matchId: 'match-1', now }), code('bad_ticket')); assert.throws(() => verifyJoinTicket(t2, { matchKey: deriveMatchKey(SECRET, 'other'), matchId: 'match-1', now }), code('bad_ticket'));
  for (const junk of ['', null, 'a.b', 'a.b.c.d']) assert.throws(() => verifyJoinTicket(junk, { matchKey: key, matchId: 'match-1', now }), code('bad_ticket'));
  assert.notEqual(deriveMatchKey(SECRET, 'm1'), deriveMatchKey(SECRET, 'm2'));
});
test('agones allocator against a fake allocator service', async () => {
  const calls = []; const ok = async (url, init) => { calls.push({ url, body: JSON.parse(init.body) }); return { ok: true, status: 200, json: async () => ({ gameServerName: 'uc-eu-abc', address: '34.1.2.3', ports: [{ name: 'game', port: 7001 }] }) }; };
  const a = new AgonesAllocator({ url: 'http://allocator', fetchImpl: ok }); const s = await a.allocate({ region: 'eu', matchId: 'm-12345678', mode: 'squad', matchKey: 'k' });
  assert.deepEqual(s, { serverId: 'uc-eu-abc', host: '34.1.2.3', port: 7001 }); assert.equal(calls[0].body.gameServerSelectors[0].matchLabels['agones.dev/fleet'], 'uc-eu'); assert.equal(calls[0].body.metadata.annotations['uc/match-key'], 'k');
  const st = (status) => new AgonesAllocator({ url: 'http://a', fetchImpl: async () => ({ ok: status < 300, status, json: async () => ({}) }) });
  await assert.rejects(st(429).allocate({ region: 'eu', matchId: 'x'.repeat(10) }), code('no_capacity')); await assert.rejects(st(500).allocate({ region: 'eu', matchId: 'x'.repeat(10) }), code('allocator_error')); await assert.rejects(st(200).allocate({ region: 'eu', matchId: 'x'.repeat(10) }), code('allocator_bad_response'));
  await assert.rejects(new AgonesAllocator({ url: 'http://a', fetchImpl: async () => { throw new Error('down'); } }).allocate({ region: 'eu', matchId: 'x'.repeat(10) }), code('allocator_unreachable'));
});
test('cost guard caps servers and allocation rate; lifecycle requeues servers that never became ready', async () => {
  const clock = { t: T0 }; const g = new CostGuard(new LocalAllocator(Array.from({ length: 10 }, (_, i) => ({ host: 'h', port: i }))), { maxServers: 2, maxPerMinute: 3, now: () => clock.t }); const req = (i) => ({ region: 'eu', matchId: `m${i}` });
  await g.allocate(req(1)); await g.allocate(req(2)); await assert.rejects(g.allocate(req(3)), code('region_at_cap')); g.ended('eu'); await g.allocate(req(3)); await assert.rejects(g.allocate(req(4)), code('allocation_rate_limit')); clock.t += 61e3; g.ended('eu'); await g.allocate(req(4));
  const L = new Lifecycle({ now: () => clock.t }); L.allocated('a', {}); L.allocated('b', {}); L.ready('b'); clock.t += 61e3; assert.deepEqual(L.sweep(), [{ matchId: 'a', action: 'requeue' }]); assert.deepEqual(L.sweep(), []); clock.t += 3601e3; assert.deepEqual(L.sweep(), [{ matchId: 'b', action: 'kill' }]);
});
test('results: signature, idempotency, replay, tampering, unknown match', () => {
  const KEY = 'r'.repeat(40), applied = []; const svc = new ResultsService({ key: KEY, onApply: (m, rows) => { applied.push(m); return rows.length; } });
  const players = [{ playerId: 'b', placement: 2, eliminations: 1, secondsAlive: 300 }, { playerId: 'a', placement: 1, eliminations: 5, secondsAlive: 600 }]; const body = { match: 'match-0001', players, idempotencyKey: idempotencyKey('match-0001', players), signature: signResult(KEY, 'match-0001', players) };
  assert.deepEqual(svc.submit(body), { applied: 2, repeated: false }); assert.deepEqual(svc.submit(body), { applied: 0, repeated: true }); assert.equal(applied.length, 1);
  assert.throws(() => svc.submit({ ...body, signature: signResult('x'.repeat(40), 'match-0001', players) }), code('bad_signature')); assert.throws(() => svc.submit({ ...body, players: [{ ...players[0], placement: 1 }, players[1]] }), code('bad_signature'));
  assert.throws(() => svc.submit({ ...body, idempotencyKey: 'x'.repeat(32) }), code('bad_idempotency_key')); assert.throws(() => svc.submit({ ...body, match: 'match-0002' }), code('bad_signature'));
  const p2 = [{ playerId: 'z', placement: 1, eliminations: 0, secondsAlive: 1 }]; assert.throws(() => svc.submit({ match: 'match-0003', players: p2, idempotencyKey: idempotencyKey('match-0003', p2), signature: signResult(KEY, 'match-0003', p2) }, () => false), code('unknown_match'));
  assert.throws(() => svc.submit({ match: 'match-0001', players: [{ playerId: 'a', placement: -1, eliminations: 0, secondsAlive: 0 }] }), code('bad_number')); assert.throws(() => svc.submit({ match: 'x', players }), code('bad_match')); assert.throws(() => new ResultsService({ key: 'short' }));
});
