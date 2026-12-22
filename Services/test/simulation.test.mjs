import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simulate } from '../tools/simulate_matchmaking.mjs';
test('simulation: busy queue fills matches and waits stay bounded; thin queue never starts below the minimum (no fake players)', async () => {
  const busy = await simulate({ perMinute: 1500, minutes: 15, seed: 7 });
  assert.ok(busy.matches > 5); assert.ok(busy.minPlayersPerMatch >= 20); assert.ok(busy.avgWaitSec < 200, JSON.stringify(busy)); assert.ok(busy.matched + busy.stillQueued <= busy.enqueued);
  const thin = await simulate({ perMinute: 1, minutes: 8, seed: 3 }); assert.equal(thin.matches, 0); assert.ok(thin.stillQueued > 0);
  console.log('    busy:', JSON.stringify(busy), ' thin:', JSON.stringify(thin));
});
