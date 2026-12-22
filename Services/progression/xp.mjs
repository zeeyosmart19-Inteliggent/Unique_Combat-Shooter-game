// XP economy (phase 18.2). One config object drives the live service, the simulator in tools/economy_sim.mjs and the numbers in Docs/economy, so they cannot drift apart.
export const XP_CONFIG = {
  perMinuteAlive: 12, aliveMinutesCap: 25, perElim: 60, elimFullCount: 10, elimAfterFull: 0.5,
  placement: [[1, 500], [5, 250], [10, 150], [25, 75]], firstWinOfDay: 300, partyBonusPerMate: 0.1, partyBonusMax: 0.3,
  shortMatchSeconds: 180, shortMatchFactor: 0.25, countedModes: ['solo', 'duo', 'squad', 'teambattle'],
  antiBoost: { sameVictimKills: 3, idleVictimKills: 4, tradePartnerKills: 4, penalty: 0.5 }, daily: { soft: 50000, hard: 80000, softFactor: 0.5 },
  levelBase: 500, levelStep: 100, maxLevel: 100,
};
/** Mode must be a real match mode: practice and custom give nothing. */
export function matchXp(r, c = XP_CONFIG) {
  if (!c.countedModes.includes(r.mode)) return { total: 0, parts: { excluded: 0 } };
  const parts = {}; const short = r.secondsAlive < c.shortMatchSeconds ? c.shortMatchFactor : 1;
  parts.survival = Math.round(Math.min(r.secondsAlive / 60, c.aliveMinutesCap) * c.perMinuteAlive * short);
  const full = Math.min(r.eliminations, c.elimFullCount), extra = Math.max(0, r.eliminations - c.elimFullCount); let el = full * c.perElim + extra * c.perElim * c.elimAfterFull;
  const s = r.suspicion ?? {}; const flags = (s.sameVictim >= c.antiBoost.sameVictimKills) + (s.idleVictim >= c.antiBoost.idleVictimKills) + (s.tradePartner >= c.antiBoost.tradePartnerKills);
  if (flags) { el *= Math.max(0, 1 - c.antiBoost.penalty * flags); parts.antiBoost = flags; }
  parts.eliminations = Math.round(el * short);
  parts.placement = (c.placement.find(([p]) => r.placement <= p) ?? [0, 0])[1] * (short < 1 ? short : 1);
  parts.firstWin = r.placement === 1 && r.firstWinOfDay ? c.firstWinOfDay : 0;
  const base = parts.survival + parts.eliminations + parts.placement + parts.firstWin, party = Math.min(c.partyBonusMax, Math.max(0, (r.partySize ?? 1) - 1) * c.partyBonusPerMate);
  parts.party = Math.round(base * party);
  return { total: base + parts.party, parts };
}
/** Applies the daily limit: full XP up to soft, reduced up to hard, nothing beyond. earnedToday is XP already paid today. */
export function applyDailyCap(earnedToday, xp, c = XP_CONFIG) {
  const d = c.daily; let pay = 0, left = xp, e = earnedToday;
  const a = Math.max(0, Math.min(left, d.soft - e)); pay += a; left -= a; e += a;
  const b = Math.max(0, Math.min(left, d.hard - Math.max(e, d.soft))); pay += Math.round(b * d.softFactor); return pay;
}
export const xpForLevel = (level, c = XP_CONFIG) => c.levelBase + c.levelStep * (level - 1);   // xp needed to go from `level` to the next one
export function levelFromXp(total, c = XP_CONFIG) {
  let level = 1, left = total, prestige = 0;
  for (;;) { const need = xpForLevel(level, c); if (left < need) return { level, into: left, next: need, prestige }; left -= need; level++; if (level > c.maxLevel) { prestige++; level = 1; } }
}
/** Level rewards: coins each level, a banner every 10, a cosmetic from the catalogue every 5. No gameplay items. */
/** After prestige (a second trip through 1 to 100) coins drop to a flat 25: found by tools/economy_sim.mjs, where an uncapped formula paid a grinder about 30 legendaries' worth of coins per season. */
export function levelReward(level, cosmetics = [], prestige = 0) {
  const r = { coins: prestige > 0 ? 25 : 50 + Math.floor(level / 10) * 25 }; if (level % 10 === 0) r.banner = `banner.level_${level}`;
  if (level % 5 === 0 && cosmetics.length) r.cosmetic = cosmetics[(level / 5 - 1) % cosmetics.length]; return r;
}
