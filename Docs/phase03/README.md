# Phase 03 - Core Player Controller (code written, NOT yet compiled or run)

Files: `Game/Source/UniqueCombat/Character/{UCMovementTuning,UCCharacterMovementComponent,UCCharacter,UCInputConfig}`, `Tests/UCMovementTests.cpp`.

## Setup
None needed: without assets the game builds the shared layout in `Rules/Input.h`. To tune values, create `DA_MovementTuning` (class UCMovementTuning) and assign it in a child Blueprint of the character.

## Input
| Context | Priority | Active when |
|---|---|---|
| Ground | 0 | Always |
| Airborne, Swim | 10 | Falling, swimming |
| Parachute, Vehicle | 20 | Freefall or gliding; vehicles do not exist yet |
| Build | 30 | Build mode |
| Spectator | 40 | Eliminated. Hides everything below |
| UI | 100 | A screen is open. Hides everything below |

`AUCPlayerController::PushInputContext` and `PopInputContext` manage the stack. Rebind with `UUCInputSettings::Rebind`: it reports the clashing action, or swaps the two keys when asked. Enhanced Input saves the result by itself. Hold or toggle for sprint, crouch and aim, the dead zone and the stick curve are in `UUCSettings`. `AimAssistScale` may slow the camera near a target, never steer it.

## How it works
- Sprint, slide and glider are move flags. Client and server run the same `Rules/Movement.h`; the server's speed limit is the tuned speed plus 5%.
- Slide, air and landing timers travel with every correction, so a correction cannot shorten or restart a slide.
- Firing, aiming and reloading stop a sprint. Each has a switch in the tuning asset. The server allows a short delay first, so honest clients are not corrected.
- Crouch keeps the player down while a ceiling is above. Sprint plus crouch slides; jumping cancels the slide with a small boost.
- Fall damage is applied only by the server. A normal full jump is a soft landing (the limit was raised from 600 to 900 cm/s).
- Double jump is in the tuning asset and off by default.

## Tests
Rules, without Unreal: `sh Tools/rules_tests/run.sh`. It repeats 600 moves over a simulated 150 ms link and needs fewer than 3 corrections, and it checks that a client who cheats is corrected.
In Unreal: `UniqueCombat.Movement.*` and `UniqueCombat.Input.*`.
By hand, dedicated server and 2 clients: `p.NetShowCorrections 1`, `Net PktLag=150`, `Net PktLoss=2`. Run, sprint, slide and jump for 10 minutes; expect fewer than 3 corrections in 10 s. Rebind a key, restart, and check that it is kept.
