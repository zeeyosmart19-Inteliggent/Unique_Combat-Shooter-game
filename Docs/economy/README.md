# Economy: XP, levels, battle pass, coins

All numbers come from the same objects the live services use (`XP_CONFIG`, `PASS`, `PRICE`), so the simulator in `Services/tools/economy_sim.mjs` cannot disagree with the game. Run it with `node Services/tools/economy_sim.mjs`.

**Important:** player behaviour in the simulator (matches per day, skill) is an assumption. Nothing here has been measured on real players. Retune after the first beta using telemetry.

## Results of the simulator (200 simulated seasons per player type, 84-day season)

| Player | Matches per season | XP per season | Level at end (prestige counted) | Pass tier at end | Reach tier 100 (%) | Coins from levels | Days to level 50 | Days to level 100 | Legendaries from level coins |
|---|---|---|---|---|---|---|---|---|---|
| casual (40 min, 3 days a week) | 79 | 66376 | 33 | 33 | 0 | 2616 | none | none | 0.93 |
| regular (100 min, 5 days) | 282 | 251929 | 67 | 110 | 100 | 8275 | 33 | none | 2.96 |
| dedicated (200 min, 6 days) | 655 | 560656 | 114 | 110 | 100 | 16793 | 18 | 68 | 6 |
| grinder (420 min, 7 days) | 1515 | 1200607 | 243 | 110 | 100 | 20029 | 9 | 37 | 7.15 |

XP to reach level 100 is 534,600. The battle pass needs 200,000 XP for tier 100 (2,000 XP per tier, doubled from 1,000 on your decision).

## What the simulator found

1. Uncapped level coins after prestige paid the grinder 83,604 coins a season. Fixed: flat 25 coins per level after prestige. This is a design change I made; confirm you agree.
2. **Pass pace (changed):** with 1,000 XP per tier a regular player finished everything in about half the season. `xpPerTier` is now 2,000: a casual player reaches about tier 33, a regular player finishes all 100 tiers plus bonus tiers around week 10 to 11 of 12, and heavier players finish earlier. Still modelled, not measured.
3. The daily soft cap (50,000 XP) is far above what any simulated player earns (the grinder averages about 14,000 XP per day), so today it only matters for boosting or bugs.

## Rules that keep it honest

* Only the server computes XP, from signed match results (`Services/results`). Practice and custom matches give nothing (the mode must be in `countedModes`).
* XP farming signals (same victim, idle victim, trade partner) cut elimination XP by 50% per signal.
* Coins and items never come from a loot box or random reward. See [compliance.md](compliance.md).
* Every coin movement is a double-entry ledger row; see [ledger.md](ledger.md).
