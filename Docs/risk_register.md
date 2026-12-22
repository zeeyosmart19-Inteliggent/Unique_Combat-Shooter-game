# Risk Register
P = probability, I = impact (L/M/H)
| # | Risk | P | I | Mitigation |
|---|------|---|---|-----------|
| 1 | 100-player server CPU cost too high | H | H | Replication Graph/Iris, tick budgets, early load tests (Phase 14), reduce player cap if needed |
| 2 | Mobile cannot run the full map/effects | H | H | Separate mobile map/render path, LOD/effects tiers, lower player cap on mobile profile |
| 3 | Content volume (island, 40+ weapons, 120+ cosmetics) exceeds team capacity | H | H | Modular kits, PCG, phased scope, outsource art, cut-lists |
| 4 | Cheating undermines fairness | H | H | Server authority, EAC, statistical detection, fast ban pipeline |
| 5 | Server and bandwidth costs exceed revenue | M | H | Measure cost/match, autoscale, warm-pool limits, soft launch |
| 6 | Art quality inconsistent / placeholder leakage | M | H | Art bible, review gates, "no placeholders in release" check |
| 7 | Legal IP exposure (resemblance to existing games) | M | H | Original content policy, originality reviews, trademark search, lawyer review |
| 8 | Netcode desyncs in building/inventory | M | H | Authority model, desync detector, fuzz tests |
| 9 | Low player population, empty queues | H | H | Smaller matches/scheduled playlists, no fake players, community building |
| 10 | Matchmaking/backend outage on launch | M | H | Load tests, autoscaling, kill switches, runbooks |
| 11 | Payment/loot-box compliance problems | M | H | Server-side ledger, no paid random boxes, legal review, age gating |
| 12 | Account takeover and data breach | M | H | argon2id, short JWTs, MFA option, pen test, audit logs |
| 13 | Shader/PSO hitches and long loads | M | M | PSO caching, async streaming, perf CI |
| 14 | Toxicity/harassment | H | M | Report/block, chat filters, moderation tooling and staffing |
| 15 | Platform certification rejections (Apple/Google) | M | M | Early pre-checks, buffer time, IAP compliance |
| 16 | Engine upgrade breaks project | M | M | Pin engine version, upgrade only between milestones |
| 17 | Team knowledge gaps in UE C++/netcode | M | H | Training, code review, architecture docs, experienced hires |
| 18 | Scope creep | H | M | Phase gates, cut-lists, decision log |
