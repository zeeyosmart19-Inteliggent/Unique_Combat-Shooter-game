import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AuthService } from '../auth/service.mjs';
import { Matchmaker } from '../matchmaking/matchmaker.mjs';
import { LocalAllocator } from '../allocator/allocator.mjs';
import { ResultsService, signResult, idempotencyKey } from '../results/results.mjs';
import { createGateway } from '../gateway/app.mjs';
const SK = 's'.repeat(40), RK = 'r'.repeat(40);
async function boot() {
  const auth = new AuthService({}), applied = [], lines = [];
  const mm = new Matchmaker({ allocator: new LocalAllocator([{ host: '127.0.0.1', port: 7777, region: 'eu' }]), secret: 'x'.repeat(40), cfg: { minPlayers: 1, softTimeoutMs: 0 } });
  const results = new ResultsService({ key: RK, onApply: (m, rows) => { applied.push(m); return rows.length; } });
  const srv = createGateway({ auth, matchmaker: mm, results, serverKey: SK, log: { info: (m, f) => lines.push(JSON.stringify({ m, ...f })), error: (m, f) => lines.push(JSON.stringify({ m, ...f })) } });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}`;
  const call = async (method, path, body, headers = {}) => { const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }); return { status: r.status, body: r.headers.get('content-type').includes('json') ? await r.json() : await r.text(), headers: r.headers }; };
  return { srv, call, mm, auth, applied, lines };
}
test('gateway end to end: register, login, queue, matched with a join ticket, signed results, replay is harmless', async () => {
  const { srv, call, mm, applied, lines } = await boot();
  try {
    const dev = 'device-12345678', creds = { email: 'zed@example.com', password: 'correct horse battery', username: 'ZedPilot', birthYear: 1993 };
    assert.equal((await call('POST', '/v1/auth/register', creds)).status, 200); assert.equal((await call('POST', '/v1/auth/register', { ...creds, extra: 1 })).status, 400);
    const li = await call('POST', '/v1/auth/login', { email: creds.email, password: creds.password, deviceId: dev }); assert.equal(li.status, 200); const auth = { authorization: `Bearer ${li.body.accessToken}` };
    assert.equal((await call('GET', '/v1/queue')).status, 401); assert.equal((await call('GET', '/v1/queue', undefined, auth)).body.state, 'idle');
    assert.equal((await call('POST', '/v1/queue', { mode: 'solo', platform: 'pc', regions: { eu: 20 } }, auth)).status, 200);
    const started = await mm.tick(); assert.equal(started.length, 1); const st = (await call('GET', '/v1/queue', undefined, auth)).body; assert.equal(st.state, 'matched'); assert.equal(st.address, '127.0.0.1:7777'); assert.equal(st.joinTicket.split('.').length, 3);
    const players = [{ playerId: 'a', placement: 1, eliminations: 3, secondsAlive: 500 }], body = { match: started[0].matchId, players, idempotencyKey: idempotencyKey(started[0].matchId, players), signature: signResult(RK, started[0].matchId, players) };
    assert.equal((await call('POST', '/v1/server/results', body)).status, 401); const sv = { 'x-server-key': SK };
    assert.deepEqual((await call('POST', '/v1/server/results', body, sv)).body, { applied: 1, repeated: false }); assert.deepEqual((await call('POST', '/v1/server/results', body, sv)).body, { applied: 0, repeated: true }); assert.equal(applied.length, 1);
    assert.equal((await call('POST', '/v1/server/results', { ...body, signature: '0'.repeat(64) }, sv)).body.error, 'bad_signature');
    assert.equal((await call('POST', '/v1/auth/logout-all', {}, auth)).status, 200); assert.equal((await call('GET', '/v1/queue', undefined, auth)).body.error, 'revoked_token');
    assert.equal((await call('GET', '/healthz')).body.ok, true); assert.ok((await call('GET', '/metrics')).body.includes('uc_mm_matches_total 1')); assert.ok((await call('GET', '/.well-known/jwks.json')).body.keys[0].x);
    assert.equal((await call('GET', '/nope')).status, 404); const log = lines.join('\n'); assert.ok(!/zed@example|correct horse|eyJ/.test(log));
    assert.ok((await call('GET', '/healthz')).headers.get('x-request-id'));
  } finally { srv.close(); }
});
test('gateway refuses oversized bodies, bad JSON, and a child account that has no parental consent cannot queue', async () => {
  const { srv, call } = await boot();
  try {
    const big = await fetch(`http://127.0.0.1:${srv.address().port}/v1/auth/login`, { method: 'POST', body: 'x'.repeat(70000) }); assert.equal(big.status, 413);
    assert.equal((await fetch(`http://127.0.0.1:${srv.address().port}/v1/auth/login`, { method: 'POST', body: '{nope' })).status, 400);
    await call('POST', '/v1/auth/register', { email: 'kid@example.com', password: 'correct horse battery', username: 'TinyPilot', birthYear: 2012 });
    const li = await call('POST', '/v1/auth/login', { email: 'kid@example.com', password: 'correct horse battery', deviceId: 'device-12345678' });
    assert.equal((await call('POST', '/v1/queue', { mode: 'solo', platform: 'pc', regions: { eu: 20 } }, { authorization: `Bearer ${li.body.accessToken}` })).body.error, 'parental_consent_required');
  } finally { srv.close(); }
});
