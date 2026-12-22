import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CATALOGUE, Telemetry, looksSensitive } from '../src/telemetry.mjs';
import { Core } from '../src/core.mjs';
import { createApp } from '../src/server.mjs';
const common = { t: 1, session_id: '3f2504e0-4f89-41d3-9a0c-0305e82c3301', build: '1.0', platform: 'Windows' };

test('telemetry: catalogue has no private fields', () => {
  for (const [name, e] of Object.entries(CATALOGUE.events)) for (const f of Object.keys(e.fields)) assert.doesNotMatch(f, /mail|token|password|secret|ticket|player_?(id|name)|user|^ip$|phone/i, `${name}.${f}`);
});
test('telemetry: accepts good events, rejects unknown, mistyped and private ones', () => {
  const t = new Telemetry(), good = { ...common, event: 'queue_join', mode: 'solo', region: 'eu', party_size: 1 };
  const bad = [{ ...good, event: 'nope' }, { ...good, event: 'constructor' }, { ...good, email: 'a@b.example' }, { ...good, mode: 'a@b.example' }, { ...good, mode: 'Bearer x' }, { ...good, region: '10.1.2.3' }, { ...good, party_size: '1' }, { ...good, t: 'x' }, { event: 'queue_join', t: 1 }, null, 7];
  assert.deepEqual(t.ingest({ events: [good, ...bad] }), { accepted: 1, rejected: bad.length });
  assert.deepEqual(t.counts, { queue_join: 1 });
  for (const events of [undefined, [], Array(101).fill(good)]) assert.throws(() => t.ingest({ events }), (e) => e.code === 'bad_events');
});
test('telemetry: sensitive values', () => {
  for (const v of ['x@y.com', 'BEARER abc', 'h:7777?Ticket=a', '192.168.0.1', 'ip 8.8.8.8 ok', 'A1b2C3d4E5f6G7h8I9j0K1l2']) assert.ok(looksSensitive(v), v);
  for (const v of ['solo', common.session_id, 'L_Aurelia', '5.5.4', '++UE5+Release-5.5-CL-40574608', '1.2.3.4567']) assert.ok(!looksSensitive(v), v);
});
test('telemetry: http endpoint needs no login and writes the sink', async (t) => {
  const file = join(await mkdtemp(join(tmpdir(), 'uc-')), 'events.ndjson');
  const app = createApp(new Core({ secret: 's'.repeat(40) }), { serverKey: 'k'.repeat(40), telemetry: new Telemetry({ file }) }); await new Promise((r) => app.listen(0, '127.0.0.1', r)); t.after(() => app.close());
  const res = await fetch(`http://127.0.0.1:${app.address().port}/telemetry`, { method: 'POST', body: JSON.stringify({ events: [{ ...common, event: 'login', method: 'guest', ok: true, duration_ms: 5 }] }) });
  assert.deepEqual(await res.json(), { accepted: 1, rejected: 0 });
  await new Promise((r) => setTimeout(r, 50)); assert.equal(JSON.parse(await readFile(file, 'utf8')).method, 'guest');
});
