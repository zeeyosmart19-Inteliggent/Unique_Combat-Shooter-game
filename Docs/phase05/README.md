# Phase 05 — Camera & Movement Mechanics

**Status: code written, NOT compiled or run.** Unreal Engine was not available where this was written.
Treat everything here as untested until you build it and run the automation tests.

## What exists
| Area | Files | Authority |
|---|---|---|
| Over-the-shoulder camera, ADS zoom, shoulder swap, FOV kicks, crouch drop | `Camera/UCCameraRig.*` | Client-only presentation |
| Spring arm with collision, pitch limits (±80°), look sensitivity, ADS sensitivity multiplier | `Character/UCCharacter.*` | Client |
| Aim state (`bIsAiming`) | `UCCharacter` | Client predicts, **server validates** (`ServerSetAiming`), replicated to others |
| Freefall (dive/flare), glider deploy, auto-deploy | `UCCharacterMovementComponent` custom modes + `Character/UCTraversalTuning.*` | Shared prediction rules, server wins |
| Mantle (jump again near a ledge) | same | Shared rules; deterministic from world geometry |
| Swimming and diving | `CMOVE_Swim`, `Rules/Traversal.h` | Shared rules; water comes from `UUCTraversalWorld`, no volume needed |
| Ladders | `CMOVE_Ladder`, `AUCLadder` | Shared rules, server wins |
| Scope picture, breath drift, crosshair, hit marker, flash, throw arc | `UI/UCAimView.cpp` | Client-only. The drift turns the view, so shots go where the cross is |
| Kill camera | `AUCCameraManager`, `Rules/Spectate.h` | Server sends the last seconds of the winner's view; off unless the match has `?KillCam=1` |
| Spectator cycling, four views | `Match/UCMatch.*`, `Camera/UCCameraManager.*` | Server picks the view target. Teammates only while one lives; free camera needs permission |
| Tests | `Tests/UCTraversalTests.cpp` | — |

## Editor steps you must do
1. Input needs no setup; see [Phase 03](../phase03/README.md).
2. Create `DA_TraversalTuning` (class `UCTraversalTuning`) and assign it to `BP_UCCharacter`. If you skip this, built-in defaults are used.
3. Freefall is started by the server: `Character->GetUCMovement()->StartFreefall()`. Phase 13 calls it when a player leaves the airship. For testing, call it from the console/cheat on the server.

## Rules implemented
- **Deploy:** hold Deploy while freefalling and at least `MinDeployHeight` (600 cm) above ground. **Auto-deploy** at `AutoDeployHeight` (1200 cm) so nobody dies by accident. Landing from an undeployed dive is deliberately lethal via the Phase 03 fall-damage curve.
- **Mantle:** only while airborne, wall ahead at chest height, ledge 130–230 cm above the feet, walkable top, room for the capsule. Ground jumps stay normal jumps.
- **Aim:** ends a sprint; cancelled automatically by slide, freefall, glide, mantle.

## Test plan
Automated: `UniqueCombat.Traversal.*` (freefall terminal speeds, glide convergence, deploy/auto-deploy rule with no dead zone, mantle path order, FOV priority, spectator index wrapping).
Manual (PIE, 2 players, dedicated server, `NetEmulation` 100 ms/2% loss):
1. Start freefall from 10 000 cm: dive vs flare feels different; deploy works only above 600 cm; auto-deploy triggers; landing under glider takes 0 damage.
2. Freefall to the ground with deploy disabled (cheat): lethal damage.
3. Mantle a 180 cm ledge from a jump; confirm no rubber-banding (`p.NetShowCorrections 1`). Try 100 cm and 300 cm ledges: must not mantle.
4. Aim while sprinting: the sprint stops and aiming starts. Remote client sees the other player's aim pose flag change.
5. Walk the camera into a wall: arm shortens, never clips through.
6. Swap shoulder with ADS active; reduce-motion option removes FOV kicks.

## Known limits (honest)
- Mantle start/end and elapsed time are **not** in saved moves; if the server corrects a client mid-mantle, the mantle may restart or abort (it aborts cleanly to falling). Fix later with a custom move-data container if playtests show it.
- Glide cannot be cancelled once open. Parachute cut-away is not implemented.
- No animation exists for any of this; see [Phase 04](../phases/04_animation.md).
- Camera values are first guesses; they need playtesting on real monitors and controllers.
- The slide camera drop, slide FOV and landing dip are also first guesses.
