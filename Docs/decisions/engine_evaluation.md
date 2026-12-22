# Engine, team, cost and risk evaluation

Written 2026-12-20. It supports [ADR-0001](ADR-0001-engine.md). **All money, effort and size figures are planning assumptions, not quotes or measurements.** Check vendor prices and licence terms before spending.

## What is known

| Item | Finding |
|---|---|
| Development machine | Apple M5, 24 GB, about 500 GB free |
| Engines installed | Unity 6000.6.0f1; no Unreal Engine |
| Code in this repository | Unreal C++ (never compiled), engine-free rules headers (tested), Node backend (tested) |
| Team size and skills | **Unknown.** Figures below assume they must be hired or learned |
| Budget | **Unknown** |

## Unreal Engine 5 against Unity 6

| Topic | Unreal 5 | Unity 6 |
|---|---|---|
| Server-authoritative shooter | Mature replication, prediction for characters, Replication Graph or Iris | Netcode for Entities is capable but asks for more custom work at this scale |
| Large world and visuals | Nanite, Lumen, World Partition built in | Achievable with more setup and tools |
| Team skills | C++ and Blueprint; steeper to learn | C#; faster to learn |
| Phones | Needs a separate lighter render path | Usually easier |
| This machine | Editor runs on macOS; a source build is large, and Linux server builds need a Windows or Linux machine (verify for the pinned version) | Editor already installed |
| Licence | Royalty above a revenue threshold | Per-seat fee above a revenue or funding threshold |
| Reuse of current code | Direct | Rules headers would be ported; client code rewritten; backend kept |

**Recommendation.** Keep Unreal 5 if the team will include at least one experienced Unreal network programmer and has a Windows or Linux build machine. If it stays one or two people without that, do not attempt 100 players: build a 16 to 32 player game in Unity 6 and keep the backend. Deciding this is cheapest now, before any art or compiled client code exists.

## Roles

| Role | Vertical slice | Production |
|---|---|---|
| Engineering (gameplay, network, backend, tools) | 3 | 6 to 9 |
| Art (character, environment, animation, technical art, VFX) | 3 | 10 to 16 |
| Design, level design, UI/UX | 1 | 3 to 5 |
| Audio | contract | 1 to 2 |
| QA, production, live operations, moderation | 1 | 4 to 8 |
| Total | about 8 | about 24 to 40 |

## Milestones

| Milestone | Assumed duration | Exit test |
|---|---|---|
| Compile and two clients connected | 1 to 3 months | VS-01, VS-02 |
| Vertical slice | 6 to 9 months | VS-01 to VS-07 in the [PRD](../product/PRD.md) |
| Production | 18 to 24 months | Content complete, capacity gate run |
| Alpha and beta | 6 months | Soak, security and device tests |
| Launch and live operations | ongoing | Release checklist |

## Hosting and bandwidth

Assumptions: 100-player match, 1.5 vCPU per match, 60 KB/s down per player (the target in [capacity](../net/capacity.md)), 1,000 players online on average, all month.

| Quantity | Formula | Result |
|---|---|---|
| Traffic per player-hour | 60 KB/s x 3600 | about 216 MB |
| Traffic per month | 216 MB x 1000 x 730 h | about 158 TB |
| Egress cost per month | at 0.01 to 0.09 USD per GB | about 1,600 to 14,000 USD |
| Match servers | 10 matches x 1.5 vCPU x 730 h at 0.03 to 0.06 USD per vCPU-hour | about 330 to 660 USD |

Databases, gateway, logs, anti-cheat, voice and idle warm servers are extra. Measure CPU per match before trusting any of it.

## Asset production

| Asset group | Planned amount | Assumed person-months |
|---|---|---|
| Island, buildings, props | 14 locations, 73 building types, 240 props | 120 to 200 |
| Characters and about 250 animation clips | 3 base bodies | 30 to 60 |
| Weapons | 40 | 20 to 40 |
| Cosmetics | 120 items | 30 to 60 |
| Audio and effects | see [briefs](../audio_vfx/README.md) | 15 to 30 |

Cut the weapon, building and cosmetic counts first if the team is smaller.

## Live operations

Needs, from the first public test: on-call cover, moderation and support staff, patching and rollback, season content, store and privacy upkeep. Plan a yearly running budget for people, which will usually exceed hosting.

## Risks and unknowns

The ranked list is in the [risk register](../risk_register.md). Unknowns that change the plan: team, budget, server cost at any player count, lowest viable PC, whether phones can run the map, and whether enough players will queue to fill matches.

## Prototype before committing

1. Compile the Unreal module and connect two clients.
2. Server frame time with 32, 64 and 100 simulated players.
3. Hit fairness at 150 and 200 ms.
4. Building replication under heavy fights.
5. Frame time of one art-complete region on the target low PC.
6. One character from model to animated in game, to measure art cost.
