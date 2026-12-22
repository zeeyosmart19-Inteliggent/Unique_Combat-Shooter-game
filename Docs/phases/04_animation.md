# Phase 04: Animation, reactions, faces and outfits

The C++ is written but has not been compiled. No clip, model or Blueprint exists yet: Unreal assets can only be made in the editor, and the clips need an animator.

## How it fits together

| Part | File | Runs on |
|---|---|---|
| Locomotion states, stride, foot lock, turn in place, spine split, action priority, hit direction, ragdoll limit | `Rules/Anim.h` (tested) | Any |
| Values for the Animation Blueprint | `Character/UCAnimInstance` | Client, worker thread |
| Reload, equip, harvest, heal, hit and elimination events | `Character/UCActionComponent` | Server decides, clients show |
| Clips, pose layers and held meshes | `Character/UCAnimationSet` (data asset) | Client |
| Ragdolls | `Character/UCBodySubsystem` | Client |
| Faces and outfits | `Rules/Appearance.h`, `Cosmetics/UCCosmeticComponent`, `UI/UCCharacterCreator` | Server checks, clients show |

**The server never waits for a clip.** It replicates "reload started, 2.2 s". Each client finds a clip and stretches it to that time. A missing clip changes nothing in the game.

## Root motion

Movement is never taken from clips. Walking, sliding and landing are in place. Mantle and eliminations may contain root movement for authoring, but import them with root motion **off**: the movement component owns the position, which keeps prediction exact.

## Build `ABP_UC_Character`

1. Create an Animation Blueprint on `SK_UC_Mannequin` with parent class `UCAnimInstance`. Turn on multi-threaded update.
2. Add one state machine with a state for each `EUCLocoState`. Every transition is `State == X`: the logic is already in C++. Blend times: 0.15 s, pivots and landings 0.08 s, slide 0.12 s.
3. In **Move**, choose a clip by `DirectionSector` (0 forward, then clockwise) and `bSprinting`. Use Stride Warping with `StrideScale`, and play at `PlayRate`.
4. After the state machine, in this order: Rotate Root Bone by `RootYawOffset`; slope lean from `Slope`; `Lean` on the pelvis; slot `FullBody`; Layered Blend per Bone from `spine_01` with the linked layer and slots `UpperBody` and `LeftArm`; Transform Bone for each `AimBones` entry; slot `Additive`.
5. Two Bone IK on `hand_l` to `LeftHandGoal` with weight `LeftHandAlpha`. Foot placement: Leg IK driven by the curves `FootLock_L` and `FootLock_R` (1 planted, 0 moving).
6. Create the layer interface `ALI_UC_WeaponPose` with `WeaponIdle` and `AimOffset`. Make one layer Blueprint for each weapon class.
7. Create the skeleton slots `UpperBody`, `LeftArm`, `FullBody`, `Additive` and `Fire`.
8. Create a `UCAnimationSet` data asset, fill it, and assign it to the `Actions` component of the character Blueprint.

For a debug map, make `L_AnimViewer`: a flat floor, one character per weapon class, and `showdebug animation`.

## Clips to make

| Group | Clips | Count |
|---|---|---|
| Walk, run | 8 directions each, in place | 16 |
| Sprint | Forward, left and right lean | 3 |
| Start, stop, pivot | 4 directions each | 12 |
| Idle, turn in place | Idle, 2 idle breaks, left 90, right 90 | 5 |
| Crouch | Idle, 8 directions | 9 |
| Slide | Enter, loop, exit | 3 |
| Jump and land | Rise, fall, soft, hard, heavy | 5 |
| Swim, climb, mantle | 4, 3, 2 | 9 |
| Parachute, glide | 3 each | 6 |
| Knocked | Crawl in 4 directions, being revived | 5 |
| Weapon poses | 11 classes: idle, 9-point aim offset | 110 |
| Weapon actions | 7 firearms: fire hip, fire aim, full reload, tactical reload, equip, holster, inspect | 49 |
| Tools and items | 3 harvest swings, build, heal, shield, throw wind-up and release | 8 |
| Reactions | 5 hit, 8 elimination | 13 |

Put the notify **UC Cue** on clips at `MagOut`, `MagIn`, `BoltRelease`, `HarvestHit`, `PropAttach`, `PropDetach`, `ThrowRelease`, `WeaponToHand`, `WeaponToBack`, `FootLeft` and `FootRight`.

## What may interrupt what

| Action | Stops on |
|---|---|
| Reload | Weapon switch, elimination. Not damage. Sprint is blocked until it ends |
| Equip, harvest, build, throw | Weapon switch, elimination |
| Heal, shield | Weapon switch, elimination |
| Inspect | Damage, weapon switch, sprint, fire |
| Emote | All of those, and moving |

Hit reactions are additive and never stop an action.

## Eliminated players

The server sends direction, cause and push once, then releases the body (`TearOff`), so it costs no more bandwidth. At most 8 bodies simulate on a client. A ninth freezes the oldest in its pose. Bodies fade after 8 seconds and never block shots or movement. The pose snapshot `Elimination` is saved for a kill camera.

## Faces

24 sliders, skin gradient, 12 eye colours, 10 hair choices (0 is none), 16 hair colours, facial hair, scars, tattoos, 2 bodies and 12 presets. All of it is 33 bytes. The backend and the game server both reject values outside the slider limits.

Open the screen with the console command `UCCreator`. It builds a plain layout in code. For the real design, make `/Game/UC/UI/WBP_CharacterCreator` with parent `UCCharacterCreator`, and `/Game/UC/UI/BP_CreatorStage` with the body meshes and lights. It shows an empty stage until `Bodies` is filled.

Asset names: `Hair_01` to `Hair_09`, `FacialHair_01` to `FacialHair_05`, all `UCCosmeticDefinition`.

## Outfits

- Name the body's material slots `Torso`, `Legs`, `Feet`, `Hands` and `Head`. An item's `HiddenRegions` hides them.
- Beyond 25 m face morphs turn off. Beyond 45 m body and clothes become one mesh. For that, turn on **Allow CPU Access** in LOD 0 of each outfit mesh. It costs memory, so measure it.
- Cloth simulates only within 25 m, on High and Epic, never on mobile.

## Tests still to run in Unreal

1. `UniqueCombat.*` automation tests.
2. 100 characters: start with `-UCAllowCheats`, then `uc.crowd 99`. Record `stat anim`, `stat scenerendering` draw calls, and milliseconds. Target: 2.0 ms for animation on the recommended PC.
3. Two clients at 150 ms: reload, get hit, switch weapon and sprint in every order; both screens must agree.
4. Eliminate 20 bots quickly on a slope and near walls: no exploding bodies, never more than 8 ragdolls in the F1 overlay.

## Not done

- **Knock-down and revive**: the animation state exists, but no game rule puts anyone in it.
- **Paid emotes**: ownership is not checked yet. `ServerEmote` accepts any emote in the set.
- **Climbing**: the state exists; there are no ladders.
- **Foot lock**: the maths is tested but not yet connected to a graph node.
