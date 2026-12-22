# UNIQUE COMBAT — Overview (created by ZEEYO)

Original 100-player third-person battle royale: land, loot, harvest, build, fight, survive the shrinking zone.
Engine: Unreal Engine 5 (C++ + Blueprints). Servers: dedicated Linux, one match per process. Backend: TypeScript or Go, PostgreSQL, Redis.
Platforms: Windows, Mac, Android, iOS, tablets.

## Systems
| # | System | Module | Phase |
|---|--------|--------|-------|
| 1 | Movement, camera, traversal | Character | 03, 05 |
| 2 | Characters, animation, cosmetics slots | Character, Cosmetics | 04, 19 |
| 3 | Island, buildings | (content) | 06, 07 |
| 4 | Weapons, shooting, damage, health | Combat | 08, 10 |
| 5 | Inventory, loot | Inventory | 09 |
| 6 | Harvesting, building | Building | 11, 12 |
| 7 | Match, zone, modes | Match | 13, 17 |
| 8 | Replication, lag compensation | Net | 14 |
| 9 | Auth, matchmaking, fleet, progression, shop, social | Online (+ Backend) | 15, 18-20 |
| 10 | UI, lobby, mobile HUD | UI | 16, 22 |
| 11 | Audio and VFX | Audio | 21 |

## Non-negotiables
Original content only; server authority; data-driven; no fake players in production; honest limitations; real tests per phase.
