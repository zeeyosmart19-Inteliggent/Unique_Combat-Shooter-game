# Materials

Exact parameter names are in [material_parameters.md](material_parameters.md). `Tools/unreal/build_materials.py` makes the masters below with those parameters. It has not been run yet. It connects colour, normal, roughness, occlusion, metal, wetness and the rarity light. A technical artist connects the rest as described here.

## Rules

- Six masters and the landscape. A new look is an instance, not a new master.
- Static switches: at most 4 per master, because each doubles the number of shaders.
- Phones use the same master with quality switch nodes: no parallax, no second normal map, no world-aligned projection except on rock.
- Limits in pixel instructions, PC / phone: arch 200/100, metal 200/100, wood 180/90, concrete 220/110, glass 150/80, weapon 220/110.

## Effects to connect

| Effect | Masters | How |
|---|---|---|
| Dirt | Arch | Vertex red x `DirtAmount` x noise at 1 m, lerp colour to `DirtColor`, roughness + 0.2 |
| Rust | Metal | Vertex green x `RustAmount` compared with a noise texture; rust is not metal and has roughness 0.85 |
| Paint | Metal | `PaintCover` minus edge wear shows bare metal |
| Moss, sun bleach | Concrete, wood | World normal Z above 0.6 |
| Cracks | Concrete, glass | Mask above 1 - `CrackAmount`; on glass it adds opacity |
| Lit windows | Glass | `InteriorBrightness` x `MPC_UC.Night` x a random value per window: about 4 of 10 are lit |
| Rarity | Weapon | Inlay (mask R) glows in `RarityColor` at epic and above, one slow pulse in 2 seconds |

## View tunnel

Leaves, branches and thin props between camera and player fade so that nobody is blinded by a bush. The game writes `ViewTunnelStart` (camera) and `ViewTunnelEnd` (chest) into `MPC_UC` every frame.

```
t        = saturate(dot(P - Start, End - Start) / dot(End - Start, End - Start))
distance = length(P - (Start + t * (End - Start)))
fade     = smoothstep(40 cm, 70 cm, distance)        1 when t = 1, so things behind the player stay
mask     = dither(fade)
```

Never use it on walls, rocks or anything that blocks shots: others would hide behind something its user no longer sees.

## Trim sheets

One 4096 sheet per set, 400 cm wide: 10.24 pixels per cm. Strips run along X. Every set uses the same strips at the same height, so a wall can change set by changing its material.

| Strip | Height px | Real size | City | Village and farm | Industry and military | Resort and desert |
|---|---|---|---|---|---|---|
| 1 | 1024 | 100 cm | Render, smooth | Lime wash | Corrugated steel | Plaster, warm |
| 2 | 1024 | 100 cm | Black glass tile | Timber boards | Poured concrete | Clay brick |
| 3 | 512 | 50 cm | Brick course | Field stone | Riveted plate | Cut sandstone |
| 4 | 512 | 50 cm | Floor tile | Floor boards | Grating | Patterned tile |
| 5 | 256 | 25 cm | Cornice | Beam | I-beam | Carved band |
| 6 | 256 | 25 cm | Window frame | Window frame | Pipe | Window frame |
| 7 | 256 | 25 cm | Door frame | Plank edge | Hazard band, own pattern | Rope and bamboo |
| 8 | 128 | 12.5 cm | Gutter | Rope | Cable tray | Brass rail |
| 9 | 128 | 12.5 cm | Bolts, plates | Nails, hinges | Bolts, welds | Studs |

Leave 16 px of bleed between strips. Phones load the 2048 mip.

## Decals

| Group | Pieces |
|---|---|
| Wear | Leak below window, rust run, crack small, crack large, edge chips, scuffs at foot height, soot |
| Ground | Tyre track, oil, puddle edge, leaves, drain stain, dust drift |
| Signs | Shop names, street names, Circuit chevron, faction marks of the three groups, safety signs drawn by us |
| Story | Chalk storm tallies, child's drawing, arrow in paint, wet footprints |

At most 4 decals overlap at one point and 30 are visible at a time on phones. No real brands, flags or scripts.
