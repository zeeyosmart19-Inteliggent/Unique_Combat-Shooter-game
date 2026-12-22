import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simulate, ARCHETYPES, totalToMax } from '../tools/economy_sim.mjs';
import { XP_CONFIG, xpForLevel, levelReward } from '../progression/xp.mjs';
test('economy simulator uses the live XP config: level 100 needs the same XP the service uses, and the sim is deterministic enough to compare', () => {
  let t = 0; for (let l = 1; l < XP_CONFIG.maxLevel; l++) t += xpForLevel(l); assert.equal(totalToMax, t);
  const casual = ARCHETYPES[0], grinder = ARCHETYPES[3]; const a = simulate(casual, 84), b = simulate(grinder, 84);
  assert.ok(a.xp > 0 && b.xp > a.xp * 5); assert.ok(b.coins < 40000, 'prestige coins must not run away');
});
test('level coins: flat 25 after prestige, no gameplay items ever', () => {
  assert.equal(levelReward(50).coins, 50 + 5 * 25); assert.equal(levelReward(50, [], 1).coins, 25); assert.ok(!('weapon' in levelReward(10, ['c.a'])));
});
