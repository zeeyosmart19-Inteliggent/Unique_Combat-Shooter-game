# Weapon art specification

One [brief](weapon_briefs.md) exists for each of the 40 guns; close combat and thrown items are at its end. No model has been made. Start with one of each kind: 10, 11, 12, 13 and 14.

## Limits

| | LOD 0 | LOD 1 | LOD 2 | LOD 3 |
|---|---|---|---|---|
| Triangles | 20,000 to 30,000 | 10,000 | 5,000 | 2,000 |
| Used | Own weapon, menu | 8 m | 20 m | 50 m |

One material, or two with glass. Textures 2048 (phones 1024): `BaseColor`, `Normal`, `ORM`, `Masks` (R rarity inlay, G wear, B light parts). Centimetres, barrel along +X, up +Z, pivot where the right hand holds.

## Sockets

| Socket | Where | X axis |
|---|---|---|
| `Muzzle` | End of the barrel | Shot direction |
| `Eject` | Opening for cases | Way they fly |
| `Magazine` | Where the magazine sits | Up into the weapon |
| `Sight` | Rail, middle | Shot direction |
| `Grip_L` | Left hand | Along the fingers |
| `Laser` | Under the barrel | Shot direction |
| `Back` | Rest point on the back | Up the spine |

`Muzzle` is only for effects. Shots start at the eye and are checked by the server, so a long barrel gives no advantage.

## Moving parts

Bones `trigger`, `bolt`, `magazine`, `selector`, and what the brief names (pump, cylinder, lever, coil). Each is a child of `root`. Clips at 30 frames per second, lengths from the table in [weapon_balance.md](../design/weapon_balance.md): the server ends a reload at that time, whatever the clip shows. Put the notifies `MagOut`, `MagIn`, `BoltRelease` from `EUCAnimCue` on the frames.

## Rarity

| Rarity | Colour change | Material | Light |
|---|---|---|---|
| Common | Body in grey and one accent | Painted, worn | - |
| Uncommon | Accent panel in rarity colour | Fresh paint | - |
| Rare | Accent and inlay | Satin metal | - |
| Epic | Inlay glows | Brushed metal, engraved line | Slow pulse |
| Legendary | Inlay glows, second accent | Polished, engraved pattern | Pulse and a small effect at the muzzle |

The shape never changes with rarity. Players must recognise the weapon first and its rarity second. Colours always come with the bar and the name in the HUD for colour-blind players.

`M_Weapon_Master` parameters are in [material_parameters.md](material_parameters.md). The game sets `RarityColor` and `RarityPulse`; do not use them for anything else.

## In the game

`DA_WeaponLooks` (class `UCWeaponLooks`, in `/Game/UC/Combat/`) holds the effects and sounds per item id: `Muzzle`, `Tracer` (reads `Start` and `End`), `Shell`, `Impact`, `Fire`, `FireFar` beyond 60 m, `Reload`, `Equip`, `Swing`, `RarityEffect`. An empty field falls back to the general cue. Effects stop at 120 m. At most 3 flashes per second at full brightness.

## Close combat and thrown items

Looks are described at the end of the [briefs](weapon_briefs.md). The starting tool, item 1, is the **Splitter**: a wedge head with a notch and a hooked grip, 70 cm, forged steel with a wrapped handle. Thrown items must be told apart by shape, without colour.

For these, only `Grip_L` and `Back` are required.

## Check

1. Export `SK_Weapon_<id>_<Name>_LOD0.fbx` to `LOD3` into `Art-Source/Weapons/`, import into `/Game/UC/Combat/Meshes`.
2. `py Tools/unreal/validate_art.py`: name, triangles per LOD, sockets, materials, texture size, length.
3. Put the mesh in the animation set, then look at it in the range (`uc.range`) at 1, 10 and 50 m, held, on the back, on the ground and in first person.
4. [Asset review](asset_review_checklist.md), with the silhouette test at 20 m next to every other weapon of the class.
