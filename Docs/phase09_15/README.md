# Phases 09 to 15: items, health, harvesting, building, match flow, networking, backend

This page says what was **tested** (ran and passed on the development Mac), what is **written** (exists, never compiled in Unreal or never run against real infrastructure) and what is **missing**. Nothing here claims that multiplayer works: no dedicated server was started and no two clients were connected.

## Tested

| Area | What ran | Result |
|---|---|---|
| Game rules (C++17, no engine) | `sh Tools/rules_tests/run.sh`, with address and undefined-behaviour checks | 1,566,427 checks, 0 failed |
| Items | Registry ids, net index, hash, CSV import; inventory with a 10,000-operation random test; 30 players on 10 items; 1,000 simulated loot matches | pass |
| Health | 30+ damage cases, consumables, downed and revive, assists, kill feed | pass |
| Harvesting | yield, weak spots, tool rules, 1,000-instance foliage cell snapshot (1,151 bytes), 5,000 removals over 200 cells (14,400 bytes) | pass |
| Building | 206 snapping cases, support and collapse, all 512 edit masks, 100,000-operation random test, 0 broken invariants | pass |
| Match flow | state machine with 100 simulated connections, zone planning over 1,000 matches (0 unreachable final circles), airship, events, result signing, reconnect tokens | pass |
| Networking | relevancy grid equals brute force on 3,122 actors, quantisation error, remote smoothing model, bit-identical input replay, Prometheus text | pass |
| Backend `Services/` | `cd Services && npm test`: 25 tests. Argon2id, EdDSA tokens and key rotation, lockout, token theft and replay, link collisions, matchmaking, allocator (fake Agones), cost guard, join tickets, signed results, gateway over real HTTP, OpenAPI coverage, simulation | pass |
| Cross-language check | A join ticket and a result signature made by Node are verified by `Rules/JoinTicket.h` and `Rules/MatchFlow.h` (`Tools/rules_tests/p15.inc`) | pass |
| Source structure | `python3 Tools/check_source.py` | 161 files, 0 problems |

The first Services run of the simulation tool (a model, not players): at 1,500 players a minute the queue matched 25,698 of 26,579 players in 465 matches, average wait 24.5 s, no match under 20 players. At 1 player a minute nothing started and 14 players stayed queued. These numbers describe the matchmaking rules with invented arrivals, not how real players behave.

## Written, never compiled or run

- All Unreal C++ for these phases: item data assets and registry subsystem, loot subsystem, inventory component, damage execution and attribute set, downed component, harvesting, build authority, match services, replication graph, metrics endpoint, Agones client, result uploader. The rules they call are tested; the Unreal glue is not.
- `Services/migrations/001_initial.sql` (PostgreSQL), `Infra/` (compose, Dockerfiles, Agones fleet and autoscaler, Terraform skeleton, Prometheus, Loki, Grafana, k6, backup and restore scripts). None of it was run: no Docker, PostgreSQL, Kubernetes, Terraform or k6 on the development machine.

## Missing or partial (be honest with yourself about these)

- **Inventory** still replicates plain arrays; the move to `FFastArraySerializer` is not done. The inventory screen (hotbar, Tab screen, tooltips, drag and drop) is not built.
- **Health:** the Gameplay Ability System wiring (ability system component on the player state, consumables as data assets) is partial. The damage maths is complete and tested.
- **Building:** the old actor-per-piece component is not migrated to the packed build authority. Both exist.
- **Harvesting:** the message that tells clients a foliage instance was removed is not wired.
- **Networking:** the state-hash RPC, the network debug overlay and the Unreal side of input replay are not written. No Replication Graph versus Iris measurement was taken, see [replication choice](../net/replication_choice.md).
- **Services:** `Services/` keeps accounts in SQLite memory (tests) and has no PostgreSQL adapter yet; the SQL schema exists but nothing reads it. Profile, party, shop, stats and social still run in `Backend/` (SQLite). A second gateway process would not share queues or sessions. Moving those to PostgreSQL and Redis is the next backend job.
- **OAuth:** the provider checks are interfaces. Verifying a real Google, Apple, Steam or Epic credential needs developer accounts and keys; none are configured.
- **Secure token storage on the client:** the platform keychain (Apple Keychain, Android Keystore, Windows Credential Manager) needs native code or a plugin; not written.
- **Mutual TLS, secret manager, gateway or WAF, backups:** described in [operations](ops.md), not set up.
- **Email delivery** for verification and password reset: the service calls a mailer interface; no provider is connected (paid service).
- **Parental consent:** the hook exists (pending until a parent follows a link). The legal rules per country and the real parent flow need legal advice.

## What artists and designers must still produce

Item icons and 3D pickups for all items, rarity frames, inventory and map UI art, harvesting hit and break effects with sounds, building piece meshes and materials (floor, wall, ramp, roof), build hologram material, storm wall visual, airship model, supply drop model and parachute, down and revive animations, kill feed and indicator art. All must be original. The tags the code uses are in [gameplay tags](../design/gameplay_tags.md).

## Other pages

[Reconnect rule](reconnect.md), [operations](ops.md), [runbooks](runbooks.md), [network tuning](../net/tuning.md), [bandwidth and capacity](../net/capacity.md), [desync runbook](../net/desync_runbook.md), [vertical slice report](../milestones/vertical_slice_report.md).
