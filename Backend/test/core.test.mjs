import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Core, CATALOG, levelFromXp, matchXp } from '../src/core.mjs';
import { createApp } from '../src/server.mjs';
const SECRET = 's'.repeat(40), KEY = 'k'.repeat(40);
let n = 0;
function setup(o = {}) { const clock = { t: Date.parse('2026-12-20T10:00:00Z') }; return { clock, core: new Core({ secret: SECRET, now: () => clock.t, ...o }) }; }
const join = (core, name = `Player${++n}`) => core.guest({ deviceKey: `${name}-`.padEnd(40, 'x'), name }).playerId;
const code = (c) => (e) => e.code === c;

test('tokens: valid, tampered, expired', () => {
  const { core, clock } = setup(); const g = core.guest({ deviceKey: 'd'.repeat(40), name: 'Nova' });
  assert.equal(core.verify(g.token), g.playerId);
  const forged = Buffer.from(JSON.stringify({ id: 'x', exp: 9e15 })).toString('base64url') + '.' + g.token.split('.')[1];
  for (const t of [forged, '', 'a.b', null, g.token + '.x']) assert.throws(() => core.verify(t), code('bad_token'));
  clock.t += 13 * 3600e3; assert.throws(() => core.verify(g.token), code('expired_token'));
  assert.equal(core.guest({ deviceKey: 'd'.repeat(40) }).playerId, g.playerId);
  assert.throws(() => core.guest({ deviceKey: 'e'.repeat(40), name: 'nova' }), code('name_taken'));
});
test('shop: charges once, refuses repeats and overspending, ledger append-only', () => {
  const { core } = setup(); const p = join(core); const item = core.shop().items.find((i) => i.price <= 500);
  assert.ok(item); const req = { itemId: item.id, idempotencyKey: 'order-0001' };
  assert.equal(core.buy(p, req).coins, 500 - item.price); assert.equal(core.buy(p, req).repeated, true); assert.equal(core.balance(p), 500 - item.price);
  assert.throws(() => core.buy(p, { ...req, idempotencyKey: 'order-0002' }), code('already_owned'));
  const other = core.shop().items.find((i) => i.price >= 800); assert.throws(() => core.buy(p, { itemId: other.id, idempotencyKey: 'order-0003' }), code('not_enough_coins'));
  const hidden = CATALOG.find((i) => !core.shop().items.includes(i)); assert.throws(() => core.buy(p, { itemId: hidden.id, idempotencyKey: 'order-0004' }), code('not_in_shop'));
  assert.deepEqual(core.equip(p, { itemId: item.id }), { [item.slot]: item.id }); assert.throws(() => core.equip(p, { itemId: other.id }), code('not_owned'));
  assert.throws(() => core.db.exec('UPDATE ledger SET amount=99999'), /append-only/); assert.throws(() => core.db.exec('DELETE FROM ledger'), /append-only/);
});
test('matchmaking: waits, matches, keeps parties, tickets single-use and server-bound', () => {
  const { core, clock } = setup({ minPlayers: 3 }); const [a, b, c] = [join(core), join(core), join(core)];
  const { code: party } = core.createParty(a); core.joinParty(b, { code: party });
  assert.throws(() => core.enqueue(a, { mode: 'solo' }), code('party_too_big')); assert.throws(() => core.enqueue(b, { mode: 'duo' }), code('leader_only'));
  core.enqueue(a, { mode: 'duo' }); core.enqueue(c, { mode: 'duo' }); core.registerServer({ serverId: 's1', address: '10.0.0.1:7777', region: 'eu', state: 'ready' });
  assert.equal(core.status(b).state, 'queued'); clock.t += 61000; core.registerServer({ serverId: 's1', address: '10.0.0.1:7777', region: 'eu', state: 'ready' });
  const [sa, sb, sc] = [a, b, c].map((p) => core.status(p)); assert.ok([sa, sb, sc].every((s) => s.state === 'matched'));
  assert.throws(() => core.consumeTicket({ ticket: sa.ticket, serverId: 'evil' }), code('bad_ticket'));
  const ta = core.consumeTicket({ ticket: sa.ticket, serverId: 's1' }), tb = core.consumeTicket({ ticket: sb.ticket, serverId: 's1' });
  assert.equal(ta.party, tb.party); assert.equal(ta.teamSize, 2); assert.throws(() => core.consumeTicket({ ticket: sa.ticket, serverId: 's1' }), code('bad_ticket'));
  clock.t += 61000; assert.equal(core.status(c).state, 'idle'); assert.throws(() => core.consumeTicket({ ticket: sc.ticket, serverId: 's1' }), code('bad_ticket'));
});
test('matchmaking: one server never gets two matches', () => {
  const { core, clock } = setup({ minPlayers: 1, maxWaitMs: 0 }); core.registerServer({ serverId: 's', address: 'h:1', region: 'eu', state: 'ready' }); const [a, b] = [join(core), join(core)];
  assert.equal(core.enqueue(a, { mode: 'solo' }).state, 'matched'); assert.equal(core.enqueue(b, { mode: 'solo' }).state, 'queued');
  const beat = (state) => core.registerServer({ serverId: 's', address: 'h:1', region: 'eu', state });
  beat('ready'); assert.equal(core.status(b).state, 'queued');           // late heartbeat must not free the server
  beat('busy'); clock.t += 25000; beat('busy'); clock.t += 25000; beat('busy'); clock.t += 25000; beat('busy'); assert.equal(core.status(b).state, 'queued');
  beat('ready'); assert.equal(core.status(b).state, 'matched');          // match finished, server reusable
});
test('results: idempotent, validated, all-or-nothing', () => {
  const { core } = setup(); const p = join(core); const r = { match: 'match-0001', players: [{ playerId: p, placement: 1, eliminations: 5, secondsAlive: 1200 }] };
  assert.equal(core.submitResults(r).applied, 1); assert.equal(core.submitResults(r).applied, 0); const f = core.profile(p);
  assert.deepEqual([f.xp, f.wins, f.elims, f.matches, f.coins, f.level], [750, 1, 5, 1, 575, 2]);
  assert.throws(() => core.submitResults({ match: 'match-0002', players: [...r.players, { playerId: p, placement: -1, eliminations: 0, secondsAlive: 0 }] }), code('bad_number')); assert.equal(core.profile(p).matches, 1);
  assert.equal(matchXp({ placement: 50, eliminations: 0, secondsAlive: 0 }), 0); assert.deepEqual(levelFromXp(0), { level: 1, into: 0, next: 500 });
});
test('social: requests, friends, blocks stay private', () => {
  const { core } = setup(); const a = join(core, 'Ash'), b = join(core, 'Birch');
  assert.equal(core.addFriend(a, { name: 'birch' }).status, 'requested'); assert.deepEqual(core.friends(b).incoming, ['Ash']); assert.equal(core.addFriend(b, { name: 'Ash' }).status, 'friends'); assert.deepEqual(core.friends(a).friends, ['Birch']);
  core.block(b, { name: 'Ash' }); assert.deepEqual(core.friends(a), { friends: [], incoming: [], blocked: [] }); assert.equal(core.addFriend(a, { name: 'Birch' }).status, 'requested'); assert.deepEqual(core.friends(b).incoming, []);
  const { code: party } = core.createParty(b); assert.throws(() => core.joinParty(a, { code: party }), code('no_party'));
  core.deleteAccount(b); assert.throws(() => core.addFriend(a, { name: 'Birch' }), code('no_player'));
});
test('http: auth, server key, limits', async (t) => {
  const { core } = setup(); const app = createApp(core, { serverKey: KEY, burst: 5, ratePerSec: 0 }); await new Promise((r) => app.listen(0, '127.0.0.1', r)); t.after(() => app.close());
  const call = (m, p, b, h = {}) => fetch(`http://127.0.0.1:${app.address().port}${p}`, { method: m, body: b, headers: h });
  const g = await (await call('POST', '/v1/auth/guest', JSON.stringify({ deviceKey: 'z'.repeat(40), name: 'Http_1' }))).json(); const H = { authorization: `Bearer ${g.token}` };
  assert.equal((await (await call('GET', '/v1/profile', undefined, H)).json()).name, 'Http_1'); assert.equal((await call('GET', '/v1/profile')).status, 401);
  assert.equal((await call('POST', '/v1/server/results', '{}')).status, 401); assert.equal((await call('POST', '/v1/server/results', '{}', { 'x-server-key': KEY })).status, 400);
  assert.equal((await call('GET', '/constructor')).status, 404); assert.equal((await call('POST', '/v1/queue', '{bad', H)).status, 400); assert.equal((await call('POST', '/v1/queue', 'x'.repeat(70000), H)).status, 413);
  let last; for (let i = 0; i < 6; i++) last = await call('GET', '/v1/shop', undefined, H); assert.equal(last.status, 429);
});
test('http: with RESULT_KEY set, unsigned or altered results are refused and signed ones are applied once', async (t) => {
  const { createHmac, createHash } = await import('node:crypto'); const RK = 'r'.repeat(40);
  const { core } = setup(); const p = join(core); const app = createApp(core, { serverKey: KEY, resultKey: RK, burst: 50, ratePerSec: 0 }); await new Promise((r) => app.listen(0, '127.0.0.1', r)); t.after(() => app.close());
  const rows = [{ playerId: p, placement: 1, eliminations: 2, secondsAlive: 600 }], text = `v1|match-0009|${p}:1:2:600`;
  const body = { match: 'match-0009', players: rows, signature: createHmac('sha256', RK).update(text).digest('hex'), idempotencyKey: createHash('sha256').update(text).digest('hex').slice(0, 32) };
  const post = (b) => fetch(`http://127.0.0.1:${app.address().port}/v1/server/results`, { method: 'POST', body: JSON.stringify(b), headers: { 'x-server-key': KEY } });
  assert.equal((await post({ match: body.match, players: rows })).status, 401);
  assert.equal((await post({ ...body, players: [{ ...rows[0], placement: 5 }] })).status, 401);
  assert.deepEqual(await (await post(body)).json(), { applied: 1 }); assert.deepEqual(await (await post(body)).json(), { applied: 0 }); assert.equal(core.profile(p).matches, 1);
});
