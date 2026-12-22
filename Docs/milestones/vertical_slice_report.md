# Vertical slice report

## Honest status

The milestone asks for 10 matches played by 8 to 16 testers. **That did not happen and cannot happen from the development environment.** No Unreal build exists, no dedicated server was started, no two clients were connected, and no person played the game. There is no playtest data, no crash rate and no frame time.

## What exists instead

- Every rule for the slice (loot, inventory, damage, downing and reviving, harvesting, building, storm, airship, results) runs as engine-free code with 1,566,427 passing checks. See [phases 09 to 15](../phase09_15/README.md).
- A backend that can register, log in, queue, allocate a server (fake allocator in tests) and accept signed results, over real HTTP in 25 passing tests.
- Unreal glue for all of it, written and not compiled.

## What the slice needs before a test day

1. A first Unreal compile of the whole module and fixing the errors that appear.
2. The greybox island, a character, one weapon of each class and placeholder audio (artists, see art lists).
3. A dedicated server image and a place to run it ([operations](../phase09_15/ops.md)).
4. 8 to 16 testers and 10 scheduled matches; collect the telemetry events the game already defines (opt-out respected).

## Triage board

| Priority | Item | Owner |
|---|---|---|
| P0 | Compile the Unreal module | engineering |
| P0 | Two clients on one dedicated server, 5 minutes without a crash | engineering |
| P1 | Inventory screen | UI |
| P1 | PostgreSQL adapter for services | backend |
| P2 | Real art for pickups and building pieces | art |
| P2 | Foliage removal message | engineering |

## Scope freeze

Until the slice test day: no new weapons, no new building piece types, no new modes. Allowed: bug fixes, tuning values in data files, and the P0 and P1 items above. Anything else goes on the board and waits.
