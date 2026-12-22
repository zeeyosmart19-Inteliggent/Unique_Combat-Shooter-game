# Playtests, balance and telemetry

No playtest has happened. This is the plan.

* **Stage 1, friends and family (10-20 people):** can a new player finish the tutorial, find a match and understand the HUD without help. Record the screen, count where they stop.
* **Stage 2, closed beta (200-1000):** full 100-player matches, ranked off, fixed weekend windows. Telemetry opt-in respected.
* **Stage 3, open beta:** store pages live, load test in the real world.

## Telemetry to read (events already defined in `Rules/TelemetrySchema.h`)

Time to first match, tutorial completion by step, queue time by region and hour, match length, deaths by cause and by weapon, weapon pick rate and TTK, storm damage share, build use, disconnect and crash rates, purchase funnel, XP per match against the [economy simulator](../economy/README.md) assumptions.

## KPIs for the go decision

Day-1 return, tutorial completion, crash-free sessions above 99.5%, queue under 60 s in main regions at peak, report rate per 1000 matches, p95 frame time on tier-matched devices inside budget.

## Balance process

Weapon changes go through data tables only, one change per patch where possible, with the weapon rules tests updated in the same change; compare pick rate and win rate per weapon before and after.
