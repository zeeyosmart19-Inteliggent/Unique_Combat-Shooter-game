#!/usr/bin/env node
// Economy simulator (phase 18.2 / 19). Uses the SAME XP_CONFIG, PASS and PRICE objects as the live services, so the numbers in Docs/economy cannot drift from the game.
// Usage: node tools/economy_sim.mjs [--json] [--seed N]. The player behaviour (matches per day, skill) is an ASSUMPTION until real beta data exists; see Docs/economy/README.md.
import { XP_CONFIG, matchXp, applyDailyCap, levelFromXp, xpForLevel, levelReward } from '../progression/xp.mjs';
import { PASS } from '../progression/battlepass.mjs';
import { PRICE } from '../economy/catalogue.mjs';
let seed = Number(process.argv[process.argv.indexOf('--seed') + 1]) || 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const ARCHETYPES = [
  { name: 'casual', minutesPerDay: 40, daysPerWeek: 3, skill: 0.35, party: 1.4 },
  { name: 'regular', minutesPerDay: 100, daysPerWeek: 5, skill: 0.5, party: 2.0 },
  { name: 'dedicated', minutesPerDay: 200, daysPerWeek: 6, skill: 0.6, party: 2.2 },
  { name: 'grinder', minutesPerDay: 420, daysPerWeek: 7, skill: 0.5, party: 1.0 },
];
function playMatch(a, firstWinToday) {
  // skill s in (0,1): placement is skewed toward 1 for high s; survival time grows with placement quality
  const u = Math.pow(rnd(), 1 + (1 - a.skill) * 3), placement = Math.max(1, Math.ceil(u * 100)), pct = 1 - placement / 100;
  const secondsAlive = Math.round(120 + pct * 1500 + rnd() * 200), eliminations = Math.round(pct * pct * 9 * (0.6 + a.skill) + rnd() * 1.5);
  return { mode: 'squad', placement, eliminations, secondsAlive, firstWinOfDay: firstWinToday, partySize: Math.round(a.party), suspicion: {}, _minutes: Math.min(secondsAlive / 60 + 3, 30) };
}
function simulate(a, days) {
  let xp = 0, matches = 0, wins = 0, coins = 0; const levels = []; let lastLevel = 1;
  for (let d = 0; d < days; d++) {
    if (d % 7 >= a.daysPerWeek) continue; let left = a.minutesPerDay, today = 0, won = false;
    while (left > 0) { const r = playMatch(a, !won); left -= r._minutes; const m = matchXp(r); const pay = applyDailyCap(today, m.total); today += m.total; xp += pay; matches++; if (r.placement === 1) { wins++; won = true; } }
    const L = levelFromXp(xp); for (let l = lastLevel; l < L.level + L.prestige * 100; l++) coins += levelReward(((l) % XP_CONFIG.maxLevel) + 1, [], Math.floor(l / XP_CONFIG.maxLevel)).coins; lastLevel = L.level + L.prestige * 100; levels.push(lastLevel);
  }
  const L = levelFromXp(xp); return { xp, matches, wins, level: L.level, prestige: L.prestige, coins, passTier: Math.floor(xp / PASS.xpPerTier), levels };
}
const SEASON_DAYS = PASS.weeks * 7, out = [];
const totalToMax = (() => { let t = 0; for (let l = 1; l < XP_CONFIG.maxLevel; l++) t += xpForLevel(l); return t; })();
for (const a of ARCHETYPES) {
  const runs = Array.from({ length: 200 }, () => simulate(a, SEASON_DAYS)); const avg = (f) => runs.reduce((s, r) => s + f(r), 0) / runs.length;
  const daysTo = (target) => { const r = runs.map((x) => x.levels.findIndex((l) => l >= target)).filter((i) => i >= 0); return r.length ? Math.round(r.reduce((s, v) => s + v, 0) / r.length) : null; };
  out.push({ archetype: a.name, matchesPerSeason: Math.round(avg((r) => r.matches)), xpPerSeason: Math.round(avg((r) => r.xp)), levelAtSeasonEnd: Math.round(avg((r) => r.level + r.prestige * 100)), passTierAtSeasonEnd: Math.min(PASS.tiers + PASS.bonusTiers, Math.round(avg((r) => r.passTier))),
    reachesPassTier100Pct: Math.round((runs.filter((r) => r.passTier >= PASS.tiers).length / runs.length) * 100), coinsFromLevels: Math.round(avg((r) => r.coins)), daysToLevel50: daysTo(50), daysToLevel100: daysTo(100),
    legendariesFromLevelCoinsOnly: +(avg((r) => r.coins) / PRICE.legendary).toFixed(2) });
}
const report = { config: { xp: XP_CONFIG, pass: PASS, price: PRICE, xpToLevel100: totalToMax, seasonDays: SEASON_DAYS }, archetypes: out, assumption: 'Player behaviour is modelled, not measured. Replace with beta telemetry before tuning.' };
if (process.argv.includes('--json')) console.log(JSON.stringify(report, null, 2));
else { console.log(`XP to reach level ${XP_CONFIG.maxLevel}: ${totalToMax}. Season: ${SEASON_DAYS} days, pass needs ${PASS.tiers * PASS.xpPerTier} XP for tier ${PASS.tiers}.`); console.table(out); }
export { simulate, ARCHETYPES, totalToMax };
