# Test plan

| Level | What | Where | State |
|---|---|---|---|
| Rules | Engine-free game rules, about 1.57 million checks with address and undefined-behaviour sanitisers | `Tools/rules_tests` | runs, passes, in CI |
| Backend | 61 tests: auth, tickets, matchmaking, wallet, shop, IAP, progression, social, security, exploits, chaos, simulation | `Services/test` | runs, passes, in CI |
| Structure | Source structure, RPC audit, docs links, localisation keys, asset checks | `Tools/check_source.py`, `check_rpc.py`, `lint_docs.py`, `loc_check.py` | run, pass, in CI |
| Engine automation | Unreal automation tests (`Game/Source/UniqueCombat/Tests`) | Unreal | **never run** |
| Multi-client | 2 to 100 real clients against one dedicated server | needs Unreal builds | **never run** |
| Soak and load | 12 hour server soak, k6 load, chaos on Postgres/Redis | needs staging infra | **never run** (a short chaos run on the economy logic exists: `Services/tools/chaos.mjs`) |
| Device | [device matrix](../perf/device_matrix.md) | needs devices | **never run** |
| Playtest | [playtests.md](playtests.md) | needs people | **never run** |

## Flaky tests

A test that fails then passes on retry is listed in `Tools/quarantine.txt` (not created yet, it would be empty) with a ticket and an owner, runs in a separate non-blocking CI job, and returns within 7 days or is deleted. Nothing is quarantined today.

## Release gate

No release candidate without: all green above, zero known crashes on the matrix, soak pass, a penetration test report with no open high findings, and a signed-off [rc_report](../launch/rc_report.md).
