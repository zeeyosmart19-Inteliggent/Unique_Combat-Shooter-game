# Character pipeline

From a Blender file to a playable body. Names and bones come from [the skeleton spec](skeleton_spec.md); style comes from the [art bible](art_bible.md).

**State:** the Blender tools are tested in Blender 5.3. The Unreal import script has not been run. No body, clothing or animation exists yet.

## 1. Bodies

Three original bases: `SK_UC_Body_Masculine`, `SK_UC_Body_Feminine`, `SK_UC_Body_Neutral`. One skeleton, one physics asset, one capsule. Start from the rig the tool makes:

```bash
blender -b -P Tools/blender/uc_character.py -- template Art-Source/Characters/UC_Body_Neutral.blend
```

## 2. Topology

- Quads on anything that bends. Triangles only where nothing deforms.
- Edge loops: shoulder 4, elbow 3 plus 1 on the inside, wrist 2, knuckles 3, hip 4 following the crease, knee 3 plus 1 behind, ankle 3, neck 4.
- Closed loops around eyes and mouth, at least 3 rings each, so face sliders stay smooth.
- The same vertex order on all three bodies at each LOD, so one set of face shapes fits all.
- Body split into regions that can be hidden under clothes: Head, Hair, Torso, Hands, Legs, Feet. Cuts sit under cuffs, collars and waistbands, with matching normals on both sides.

## 3. UVs

| Set | Use |
|---|---|
| UV0, tile 1001 (0-1) | Skin |
| UV0, tile 1002 onwards | Clothing, one tile per slot |
| UV1 | Optional wrap and decal projection |

Mirror only hands, feet and hidden skin. Pad 8 px at 2K. UDIM tiles are for authoring: the export for phones bakes them to one atlas, because mobile does not use virtual textures here.

## 4. Budgets, whole dressed character

| | LOD0 | LOD1 | LOD2 | LOD3 | Influences |
|---|---|---|---|---|---|
| PC triangles | 70,000 | 32,000 | 14,000 | 5,000 | 8 |
| Mobile triangles | 25,000 | 12,000 | 5,000 | - | 4 |
| Screen size (start) | 1.0 | 0.35 | 0.15 | 0.06 | |

Drop fingers to one bone at PC LOD2 and mobile LOD1. Drop face shapes from LOD2. Textures: body 2K (4K for close-ups only), clothing 2K, BC7 on PC, ASTC 6x6 on mobile.

## 5. Skinning

- Weights add up to 1. No vertex without a weight. Twist bones carry 30-70% of forearm and upper-arm roll.
- Test poses: T, A, crouch, sprint extremes, two-handed aim up and down 80 degrees, slide, glide, arms overhead.

## 6. Check and export

```bash
blender -b FILE.blend -P Tools/blender/uc_character.py -- validate
```

```bash
blender -b FILE.blend -P Tools/blender/uc_character.py -- export UC_Body_Neutral Art-Source/Export
```

Add `--mobile` for phone limits. Export refuses to run when validation fails. Checks: bone names and parents, scale, weights, influences, UVs, LOD numbering, triangles. It cannot judge edge flow, style or clipping; a person does that.

Windows and Mac users may need the full path to the Blender program.

## 7. Unreal import settings

`Tools/unreal/import_character.py` applies these. By hand, use the same values.

| Setting | Value |
|---|---|
| Skeleton | `SK_UC_Mannequin` (leave empty for the very first import) |
| Normals | Import normals and tangents |
| Morph targets | On |
| Materials, textures, physics asset | Do not create |
| Uniform scale | 1.0, convert scene on, force front X off |
| Compatible skeletons | Add the UE5 mannequin for retargeting |

## 8. Physics asset `PA_UC_Mannequin`

Fifteen bodies, listed with sizes and masses in `Content-Data/character/physics_asset.json`: head, neck, chest, abdomen, pelvis, and both upper arms, lower arms, thighs, calves and feet. Build it once in the Physics Asset Editor. Cosmetics never alter it.

| Zone | Bodies | Damage |
|---|---|---|
| Head | head, neck | Weapon head multiplier |
| Body | chest, abdomen, pelvis | 1.0 |
| Limb | arms, legs, feet | `limbMultiplier`, not in the weapon rules yet |

**Not connected yet:** server hit tests still use the body capsule plus a head height. Per-bone rewind needs the bone poses on the server, so it waits for the first real animation set.

## 9. Materials

| Master | Purpose | Parameters |
|---|---|---|
| `M_UC_Skin` | Subsurface Profile `SSP_UC_Skin` | `SkinTone` 0-1 through `T_UC_SkinRamp`, `ScarMask`, `ScarIndex`, `TattooMask`, `TattooIndex` |
| `M_UC_Eye` | Refraction on PC, flat on mobile | `EyeColor` index |
| `M_UC_Hair` | Cards everywhere; strands only on the creator screen on PC | `HairColor` index |
| `M_UC_Cloth` | All outfits | `TintMask` RGB, `TintA/B/C`, `TeamTint`, `TeamTintAmount`, `RarityColor`, `RarityPulse`, `WindStrength`. All masters also need `DitherFade` (1 solid, 0 gone) for bodies fading out |

Mobile versions are static switches of the same masters: no subsurface, no refraction. Parameter names are used by `UUCCosmeticComponent`; do not rename them.

## 10. Artist hand-off

| Deliverable | Count |
|---|---|
| Base bodies with LOD0-3 and mobile LOD0-2 | 3 |
| Face shapes named as in the skeleton spec, each with a `_neg` partner | 24 pairs |
| Base faces | 12 presets, built from the sliders |
| Hair styles with LODs and a helmet-safe version | 10 |
| Facial hair / scar and tattoo masks | 5 / 8 |
| Physics asset | 1 |
| Master materials and profiles | 4 |
| Starter outfits: meshes, tint masks, hidden regions, `UUCCosmeticDefinition` | 6 |
| Animation set | See [locomotion](../phases/04_animation.md) |

Each delivery includes the `.blend` source, FBX files, textures as 16-bit PNG, a turntable and a completed [review checklist](asset_review_checklist.md). Use the engine mannequin for testing only. Never ship it.
