# Landscape material

`M_Landscape_Master`, with `MI_Landscape_PC` and `MI_Landscape_Mobile`. To be built in Unreal; `Tools/unreal/build_materials.py` does not make it.

## Layers

| Layer | Weight file | Repeats every | Height blend sharpness | Automatic rule when not painted |
|---|---|---|---|---|
| Grass | grass | 4 m | 0.4 | slope under 30° |
| Forest floor | forest | 4 m | 0.4 | - |
| Dry sand | sand | 5 m | 0.2 | height 0 to 4 m, or the mesa |
| Wet sand | wetsand | 5 m | 0.2 | height under 1 m, river bank |
| Rock | rock | 8 m, triplanar | 0.6 | slope over 38° |
| Snow | snow | 6 m | 0.5 | height over 140 m, slope under 40° |
| Road shoulder | road | 4 m | 0.5 | from the road splines |
| Field | farmland | 3 m | 0.5 | - |

## Graph

```
for each layer:  MF_LayerSample(Albedo+Height, Normal+Rough+AO)     two textures, shared sampler
   near:   tiling above
   far:    the same texture at 1/6 of the repeats, blended in from 25 to 60 m     hides repetition
   rock:   MF_Triplanar (3 projections PC, 1 vertical projection mobile)

auto weight  = slope (world normal Z) and height rules in the table
final weight = lerp(auto weight, painted weight, saturate(sum of painted weights))     painting always wins
blend        = MF_HeightBlend(final weight, height, sharpness)

macro        = 3 noise octaves at 40, 160 and 640 m, 12% on colour and 6% on roughness
wetness      = MPC_UC.Wetness * (1 - slope) -> colour x 0.65, roughness x 0.4, puddles where the height is low
snow cover   = MPC_UC.Cloud does nothing here; fresh snow is a separate event parameter, SnowCover, default 0

output -> Runtime Virtual Texture (base colour, normal, roughness, specular) and pixel depth offset for props
output -> Landscape Grass: Grass, Forest floor and Field each feed one grass type
```

Roads, decals and the lowest 30 cm of rocks read the virtual texture, so they blend with the ground.

## Limits

| | PC | Phone |
|---|---|---|
| Instructions, pixel shader | under 300 | under 120 |
| Samplers | shared, up to 32 textures | 8 |
| Layers per component | 5 | 3 |
| Triplanar | rock only | no |
| Virtual texture | 8 m tiles, 2 cm per pixel near | off; colour is baked to one 2K picture per 512 m cell |
| Macro variation | 3 octaves | 1, from the vertex |
| Puddles | yes | only darker and smoother |

Check with **Window, Statistics** in the material editor and the *Shader Complexity* view. These are targets, not measurements.

## Textures

All must be made by us or bought with a licence for shipped games. Save each licence in `Docs/legal/licences/`. Photo scans of a real place are fine if we take them.

| Set | Files | Size PC / phone | Where to get it | Licence |
|---|---|---|---|---|
| Grass, forest floor, field | `T_Ground_<Layer>_AH`, `_NRO` | 4096 / 1024 | Made in Substance Designer | Own work |
| Sand dry and wet | `T_Ground_Sand_AH`, `_NRO` (wet is the same set, darker) | 4096 / 1024 | Own photo scan of a beach | Own work |
| Rock | `T_Ground_Rock_AH`, `_NRO` | 4096 / 1024 | Own scan, or Megascans | Own, or Epic licence: confirm terms first |
| Snow | `T_Ground_Snow_AH`, `_NRO` | 2048 / 512 | Substance Designer | Own work |
| Road shoulder | `T_Ground_Gravel_AH`, `_NRO` | 2048 / 1024 | Own photo scan | Own work |
| Macro noise | `T_Macro_Noise` | 1024 / 512 | Any noise tool | Own work |

`AH`: colour without baked light in RGB, height in A. `NRO`: normal X and Y, roughness, occlusion. Colour values between sRGB 30 and 240, saturation under 55% (see the [art bible](../art/art_bible.md)).

## Acceptance

- [ ] No repetition visible from 30 m up, at noon and at dusk
- [ ] Cliffs do not stretch
- [ ] Painting a layer replaces the automatic result completely
- [ ] `uc.weather 2` wets the ground and `uc.weather 0` dries it
- [ ] Instruction counts are below the limits, written down with the engine version
