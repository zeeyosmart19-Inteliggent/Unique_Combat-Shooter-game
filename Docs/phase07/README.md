# Phase 07: structures and interactive environment

**Status.** 73 building types, their rooms and the underground are made by rules tested here. The actors are C++ that has never been compiled. All art is still to be made.

| Topic | Where | State |
|---|---|---|
| Building kit, regions, signs | [modular_pipeline.md](../art/modular_pipeline.md) | Specification |
| Materials, trim sheets, decals | [materials.md](../art/materials.md) | Specification and editor script |
| Props and interiors | [props.md](../art/props.md), [interiors.md](../art/interiors.md) | List of 240, rules, checklist |
| Rooms, stairs, loot places | `Rules/Layout.h` | Tested |
| Doors, lifts, glass, crates, barrels | `World/UCInteractables.*` | Written |
| Crates, lockers, machines, safes | `Inventory/UCPickup.*` | Written |
| Understation and the vault | `Rules/Layout.h`, `AUCSecretDoor` | Rules tested, actor written |
| Vehicles | `Vehicles/UCVehicle.*`, [ADR-0004](../decisions/ADR-0004-vehicles.md) | Rules tested, actor written |

## The vault

A wall in Ironhold Command hides a door. Three dials beside it must show the symbols painted on three pipes in other rooms. The answer is new in each match and exists only on the server; a client learns a symbol only by being near its clue. Behind the door are four crates with rare items or better.

## Left out on purpose

Zip lines and launch pads were optional and are not built. One boat exists, on the small greybox lake, because the greybox has no sea.

## Tests with people and a dedicated server

None has been run.

1. 20 players open and close one door for a minute at 150 ms. All clients agree on its state at the end; nobody is stuck inside it.
2. Elevator: 8 players ride, jump, build and shoot for 10 minutes. Nobody falls through; a player under the cabin is not crushed.
3. 4 players open one safe together. The loot appears once.
4. 10 vehicles in one street at 150 ms and 2% loss: server under 33 ms per tick, corrections under 30 cm on average.
5. Shoot the driver out, blow up a full car, leave at full speed, drive into water.
6. Solve the vault, then try it with one wrong symbol, and from a client that sends dial turns from far away.
7. On a phone: hold and tap prompts work with the thumb on the right side.
