# Phase 08: weapons

**Status.** All weapon numbers, firing, spread, recoil, reload, rewind, explosion and close combat rules are tested here without Unreal. The component, projectiles, HUD and effects are C++ that has never been compiled. No model, sound or effect exists.

| Topic | Where |
|---|---|
| Numbers for 40 guns | `Content-Data/weapons/weapons.csv`, checked and turned into code by `Tools/weapons/weapons.py` |
| Balance page | [weapon_balance.md](../design/weapon_balance.md) |
| Art | [weapon_art_spec.md](../art/weapon_art_spec.md), [weapon_briefs.md](../art/weapon_briefs.md) |
| Firing, ammunition, phases | `Rules/Weapon.h`, `Combat/UCWeaponComponent.*` |
| Hit detection | `Rules/LagComp.h` |
| Explosives, thrown items | `Rules/Explosive.h`, `Combat/UCThrown.*`, `Combat/UCBlast.cpp` |
| Close combat | `Rules/Melee.h` |
| Looks and sounds | `Combat/UCWeaponPresentation.*` |

The plan asked for one `UWeaponDefinition` asset per weapon. The CSV does that work: it can be compared in a review, checked by script and read by the server without assets. Looks, which artists edit, are in a data asset.

## Who decides what

1. The player's machine shows the shot at once and sends origin, direction, time and shot number.
2. The server checks rate, ammunition, phase, origin (150 cm from the eye), time and direction. Then it puts the other players back to where the shooter saw them and traces.
3. Spread comes from a seed that the server gave to this player, plus the shot number. Both sides compute the same offset, so tracers are honest.
4. Ammunition in the magazine and reserve changes only on the server.

## Known limits

- **200 ms.** Players are put back by at most 200 ms, which includes 50 ms of smoothing. In the test, aimed shots at a running target all hit up to 150 ms round trip. **At 200 ms only 230 of 560 (41%) hit.** Beyond 150 ms players must lead a running target. A higher limit would let slow connections hit people who are already behind a wall.
- The plan said to refuse shots older than 250 ms. We add the player's own round trip, or a player at 200 ms could not shoot at all. The rewind itself stays at 200 ms.
- A modified client can compute its next spread from the seed and aim against it. Accepted for honest tracers; `FSuspicion` counts hit and headshot rates for review.
- Hit shapes follow stance and height (head, chest, hips, arms, legs), not the animated skeleton, because a dedicated server does not animate. A head leaning in an animation is not followed.
- Turret and blocking with close combat weapons were optional and are not built.

## Developer tools

`uc.range` places targets at 10, 25, 50, 100 and 200 m and one runner at 30 m. Each shows damage, time and hits of the last elimination. `uc.WeaponDebug 1` draws the spread of 300 shots, the recoil path, damage per second and shots needed. `uc.HitDebug 1` draws the rewound bodies. `uc.giveweapon <id>` gives any item.

## Weekly balance routine

1. Export `elimination` telemetry by `item_id`, `distance_m` and `headshot` for the last week. At least 2,000 eliminations per weapon, otherwise wait.
2. Compare share of eliminations with share of pickups in the group. A weapon more than 15% away from its class is a candidate. One change per weapon and week, at most 8%.
3. Edit the CSV and run `python3 Tools/weapons/weapons.py`. It refuses numbers out of range and names weapons outside the band. A deliberate exception needs a reason in `ON_PURPOSE`.
4. Try the change for ten minutes in the range and in one match with bots, then have it reviewed.
5. Note the reason in the change itself. Look again after 7 days.

Pickups are not sent as telemetry yet, so step 2 can only use loot weights from the CSV until they are.

## Tests with people and a dedicated server

None has been run.

1. 600 rounds per minute held for 60 s at 20 and at 144 frames per second: the server counts 600 ± 1 shots. (The rule itself passes here.)
2. 100 and 200 ms round trip: shoot a runner at 30 m. Expect all hits at 100 ms and misses at 200 ms as described above.
3. Change weapon during a reload, 50 times: ammunition before and after adds up.
4. Frag behind a wall: no damage. In the open: at most 150 to a full player.
5. 20 explosions in one second with 60 players: server tick under 33 ms.
6. Smoke: aim slowdown and test bots do not work through it.
7. Two players strike each other at the same time at 150 ms: both hits count.
