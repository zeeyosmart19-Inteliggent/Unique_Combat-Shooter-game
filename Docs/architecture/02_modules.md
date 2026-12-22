# Module Map

Modules: Core, Character, Combat, Inventory, Building, Match, Net, UI, Audio, Online, Cosmetics.

Allowed dependencies (arrow = "may depend on"). No cycles. Cross-module communication upward uses interfaces/delegates, not includes.

```
Core        <- (none)
Net         -> Core
Character   -> Core, Net
Cosmetics   -> Core, Character
Inventory   -> Core, Net
Combat      -> Core, Net, Character, Inventory
Building    -> Core, Net, Inventory, Combat
Match       -> Core, Net, Character, Combat, Inventory, Building
Audio       -> Core
Online      -> Core
UI          -> Core, Character, Combat, Inventory, Building, Match, Cosmetics, Online (read-only view models)
Game (top)  -> all
```
Rules: Combat reports eliminations to Match via IUCMatchEvents (defined in Core). Audio/VFX are driven by gameplay events, never the reverse. Only UI and the top-level game module may depend on many modules.

## As built (Phases 05-26)
All code is in one Unreal module; the names above are folders. `Rules/` is engine-free C++ and may be included by anyone. Known exception to the graph: `Game/` (pawn and mode) and `UI/UCMatchHUD.cpp` include each other at .cpp level, as do `Match/` and its test bot. `Character/` uses `Core/UCGameplayEnums.h` for weapon classes instead of including `Inventory/`; `Combat/`, `Building/` and `Cosmetics/` call `Character/UCActionComponent` to show actions. Break these with interfaces before splitting into separate modules.

`World/` (island, sky, doors, plants) and `Vehicles/` were added in Phases 06 and 07. `World/` may depend on Core, Net, Audio, Inventory and Vehicles; `Vehicles/` on Core, Net, Audio, Character and Combat. `Character/` reads water and ladders from `World/UCTraversalWorld` and holds a pointer to the vehicle it sits in: two more .cpp-level exceptions.

Generated files, never edited by hand: `Rules/WorldTable.h` (`Tools/world/gen_world.py`), `Rules/WeaponTable.h` (`Tools/weapons/weapons.py`).
