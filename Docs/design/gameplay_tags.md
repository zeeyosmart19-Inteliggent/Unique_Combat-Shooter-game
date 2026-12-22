# Gameplay tags

Tags registered by `FUCTags` in `Combat/UCAbilities.cpp`. Names are fixed because data assets and the damage execution refer to them.

| Tag | Meaning |
|---|---|
| `UC.State.Invulnerable` | Takes no damage |
| `UC.State.SpawnProtected` | Short protection after landing |
| `UC.State.Downed` | Waiting for a revive |
| `UC.State.UsingItem` | Consumable in progress |
| `UC.State.Eliminated` | Out of the match |
| `UC.Data.Damage.Base` | SetByCaller base damage |
| `UC.Data.Damage.Kind` | SetByCaller damage kind (bullet, explosive, storm, fall and so on) |
| `UC.Data.Damage.Region` | SetByCaller body region |
| `UC.Data.Damage.Distance` | SetByCaller distance in cm |
| `UC.Data.Damage.Rarity` | SetByCaller rarity |
| `UC.Data.Damage.BypassShield` | SetByCaller, 0 or 1; storm and fall set it |

Adding a tag needs a matching case in the execution tests (`Tools/rules_tests/p10.inc`).
