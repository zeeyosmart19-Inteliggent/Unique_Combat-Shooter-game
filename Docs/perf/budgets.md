# Performance budgets

These are **targets, not measurements.** Nothing in this repository has been profiled on real hardware (there is no Unreal Engine on the machine that wrote this). The numbers live in `Game/Source/UniqueCombat/Rules/Perf.h`, are checked for consistency in `Tools/rules_tests/p21.inc`, and must be replaced by measured values as soon as a build exists.

| Tier | Target fps | Frame ms | Game thread ms | Render thread ms | GPU ms | Render scale % | Memory MB | Shadow res | View distance % | Particles | Draw calls |
|---|---|---|---|---|---|---|---|---|---|---|---|
| pc_low | 60 | 16.6 | 7.0 | 7.0 | 15.0 | 80 | 6000 | 1024 | 70 | 4000 | 3500 |
| pc_mid | 60 | 16.6 | 6.0 | 6.0 | 14.0 | 100 | 8000 | 2048 | 100 | 8000 | 4500 |
| pc_high | 144 | 6.9 | 3.5 | 3.5 | 6.5 | 100 | 12000 | 4096 | 100 | 16000 | 6000 |
| phone_low | 30 | 33.3 | 14.0 | 12.0 | 30.0 | 60 | 2200 | 512 | 50 | 1500 | 1200 |
| phone_mid | 40 | 25.0 | 11.0 | 9.0 | 22.0 | 75 | 3000 | 1024 | 70 | 2500 | 1800 |
| phone_high | 60 | 16.6 | 7.0 | 7.0 | 15.0 | 85 | 4000 | 1024 | 85 | 4000 | 2500 |
| tablet | 60 | 16.6 | 7.0 | 7.0 | 15.0 | 80 | 4000 | 1024 | 80 | 4000 | 2800 |

Rules (tested): the largest thread budget must fit the frame; game plus render thread must not exceed 1.2 frames; frame ms must match the target fps.

## Regression gate

A build fails if its P95 frame time is more than 5% (and 0.3 ms) worse than the baseline, its P99 more than 10% (and 0.5 ms) worse, or memory grew more than 3% (`PerfRegression`). The capture that feeds it is described in [profiling_plan.md](profiling_plan.md).

## Device tiers

`ClassifyDevice` picks a tier from platform, memory and a GPU score; unknown devices get the lowest tier. On phones a thermal controller steps the plan down one level after 10 seconds of heat and back up after 30 seconds of cool, so it never flickers: serious heat caps at 30 fps and 60% effects, critical at 20 fps.

## Package size

Base install must stay under the store limit (Android base 200 MB through Play Asset Delivery, rest on demand); `PackageProblems` checks the chunk list. Real chunk sizes are unknown until a cooked build exists.
