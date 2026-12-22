# Bandwidth and capacity (estimates, not measurements)

Every number here is an estimate from the rules tests or from stated assumptions. Nothing was measured on a real server with real clients. Replace them after the first load test.

## Bandwidth per client (estimate)

| Source | Estimate | Basis |
|---|---|---|
| Player pawns | 30 Hz inside 50 m, 10 Hz beyond, relevant out to 150 m; mean 2.8 relevant players per viewer in the 3,122-actor test | `Rules/NetPlan.h`, grid test |
| Quantised position | at most 0.5 cm error, rotation at most 0.0027 degrees | quantisation test |
| Building pieces | 12 bytes per packed piece; 50 builders placing and editing came to about 46.9 KB/s total across all clients in the model | build bandwidth model |
| Foliage | removal list of 5,000 instances over 200 cells is 14,400 bytes | harvest test |

Design target (a goal, not a result): under 60 KB/s down and 15 KB/s up per player at 100 players, adaptive down-scaling when a client's measured round trip rises (`AdaptiveScale`). To verify: the Unreal network profiler and `net.stat` on a 100-bot match.

## Server cost (assumption)

Assumed one dedicated server needs 1.5 cores and 3 GiB for 100 players (the fleet requests these). This is a guess to size infrastructure; measure it with 100 bots first.

## Plan to 100,000 concurrent players

| Quantity | Value | How |
|---|---|---|
| Matches | 1,000 at 100 players | 100,000 / 100 |
| Game server cores | about 1,500 | 1,000 x 1.5 (assumption) |
| Game server memory | about 3 TB | 1,000 x 3 GiB (assumption) |
| Token refreshes | about 111 per second | 100,000 clients / 900 s |
| Login peak | unknown | depends on launch behaviour; plan for 10x the refresh rate during a launch hour |
| Matchmaker | one process per region, tick 1 s | pools are independent, so shard by region and mode |

Steps in order: run k6 against one gateway (target 5,000 requests per second), move queues and sessions to Redis so several gateways can run, move accounts to PostgreSQL with a read replica, run the 100-bot server test, then size fleets per region from the measured cost. The cost ceiling is `maxReplicas` in each fleet plus `UC_MAX_SERVERS` in the allocator.
