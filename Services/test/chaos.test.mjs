import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chaos } from '../tools/chaos.mjs';
test('economy chaos: faults in the middle of purchases, duplicate keys and retries leave the ledger exact', () => {
  for (const seed of [1, 2, 3]) { const r = chaos({ accounts: 60, ops: 4000, seed }); assert.deepEqual(r.problems, [], JSON.stringify(r)); assert.ok(r.faultsInjected >= 20 && r.purchases > 100 && r.retriesAnswered >= 1, JSON.stringify(r)); }
});
