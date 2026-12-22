# Profiling plan

Run on real devices from the [device matrix](device_matrix.md). Do these in order and record every result in `Docs/perf/results/` (not created yet: there are no results).

1. **Baseline capture:** a scripted 5 minute run on the main map with 100 bots-free replay (recorded inputs) at three spots: airship drop, dense town, final circle. Capture frame times, `stat unit`, `stat gpu`, Unreal Insights traces, memory (`memreport -full`).
2. **Budget check:** compare P95 and P99 against [budgets.md](budgets.md) for the device's tier. Anything over goes on the list, sorted by cost.
3. **Rendering:** draw calls, shadow cost, foliage instances, Lumen/Nanite settings per tier, upscaler quality.
4. **CPU:** game thread: animation (LOD and update rate for distant characters), movement, replication, physics; use the replication graph counters (`UCNetMetrics`).
5. **Memory and streaming:** texture pool, mip drops (`MipDropsNeeded` tells how far a pool is oversubscribed), world partition cell sizes, hitches on streaming.
6. **Mobile:** 20 minute thermal soak at 60% battery, record when the thermal controller steps down.
7. **Server:** dedicated server tick under 100 players, CPU per match, bandwidth per player (budgets in `Docs/net/tuning.md`); backend load with `Infra/k6` at 50,000 requests per second against a staging stack, and the cost per match.

Cost per match and the 50k RPS target have not been measured; they need a staging environment and k6 (not installed here).
