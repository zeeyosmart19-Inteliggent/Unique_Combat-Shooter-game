import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TABLES, validAppearance } from '../src/appearance.mjs';
import { Core } from '../src/core.mjs';
const neutral = '01' + '80'.repeat(24) + '80' + '00'.repeat(7);
const at = (i, byte) => neutral.slice(0, i * 2) + byte + neutral.slice(i * 2 + 2);

test('limits match the game header', () => {
  const h = readFileSync(new URL('../../Game/Source/UniqueCombat/Rules/Appearance.h', import.meta.url), 'utf8');
  const sliders = [...h.matchAll(/\{"(\w+)", "\w+", (-?[\d.]+)f?, (-?[\d.]+)f?\}/g)].map((m) => [Number(m[2]), Number(m[3])]);
  const looks = [...h.match(/static const FLookRange R\[\] = (.*);/)[1].matchAll(/\{"\w+", (\d+)\}/g)].map((m) => Number(m[1]));
  assert.deepEqual(sliders, TABLES.SLIDERS); assert.deepEqual(looks, TABLES.LOOKS);
  assert.equal(Number(h.match(/Version = (\d+)/)[1]), TABLES.VERSION);
});
test('accepts neutral, rejects anything malformed or out of range', () => {
  assert.ok(validAppearance(neutral));
  for (const bad of [null, '', 5, neutral + '00', neutral.slice(2), neutral.replace('01', '02'), at(3, 'zz'), neutral.toUpperCase().replace('01', '0A'), at(8, 'ff'), at(27, '0a'), at(32, '02'), at(1, '00')]) assert.equal(validAppearance(bad), false, String(bad));
});
test('saved, sent to the game server with the ticket, erased with the account', () => {
  let t = 1e12; const c = new Core({ secret: 'x'.repeat(32), minPlayers: 1, maxWaitMs: 0, now: () => t });
  const { playerId: id } = c.guest({ deviceKey: 'd'.repeat(32), name: 'Faces' });
  assert.equal(c.profile(id).appearance, null);
  assert.throws(() => c.setAppearance(id, { appearance: at(8, 'ff') }), /bad_appearance/);
  const look = at(27, '09'); c.setAppearance(id, { appearance: look });
  assert.equal(c.profile(id).appearance, look);
  c.registerServer({ serverId: 's', address: '127.0.0.1:7777', region: 'eu', state: 'ready' });
  const { ticket } = c.enqueue(id, { mode: 'solo' });
  assert.equal(c.consumeTicket({ ticket, serverId: 's' }).appearance, look);
  c.deleteAccount(id); assert.equal(c.profile(id).appearance, null);
});
