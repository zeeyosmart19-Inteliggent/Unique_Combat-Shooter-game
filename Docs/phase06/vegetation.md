# Plants

## Two kinds, on purpose

| | Cover | Decoration |
|---|---|---|
| Examples | Trees, big rocks, wrecks | Grass, flowers, small shrubs, pebbles |
| Placed by | `UCRules::Scatter` from the match seed, drawn by `AUCPlantField` | PCG and Landscape Grass |
| Blocks shots, gives material | Yes | No |
| Changes with graphics quality | **Never** | Density 100, 60 or 0% (`grass.DensityScale`) |

If a low setting removed a tree, its user would see players whom others cannot see. So only decoration below 40 cm changes. Grass is shorter than a crouched player everywhere.

## Cover per hectare

| Biome | Pieces | Trees | Rocks | Scrap |
|---|---|---|---|---|
| Temperate | 42 | 78% | 18% | 4% |
| Tropical | 24 | 80% | 14% | 6% |
| Desert | 12 | 20% | 72% | 8% |
| Farmland | 7 | 70% | 10% | 20% |
| Residential | 18 | 70% | 8% | 22% |
| Alpine | 26 | 55% | 42% | 3% |

## Species

Real plant families, modelled by us. Heights in metres.

**Trees (8):** umbrella pine 14, silver birch 12, maple 11, snow fir 16, coconut-like palm 10 (leaning trunk), wind-bent cypress 8, dry acacia 6, orchard apple 5.

**Shrubs (12):** hazel, juniper, gorse, fern clump, hydrangea, sea grape, dwarf pine, sage, thorn bush, boxwood hedge, blackberry, reed clump. All under 1.1 m, except the hedge at 1.4 m, which is placed as cover.

**Grasses (6):** meadow, tall dry, dune, alpine tuft, forest moss, wheat stubble.

**Rocks (10):** granite boulder in three sizes, basalt columns in two, sandstone slab, sandstone stack, river stone group, snow-capped boulder, scree patch.

**Dead wood (5):** fallen trunk, hollow log, stump, root plate, drift wood.

**Flowers (7):** poppy, cornflower, heather, edelweiss, sunflower, lavender, sea thrift.

**Hero trees (4), placed by hand:** the biggest pine above the Root Cellar, the square maple of Maple Hollow, the twisted cypress on the mesa edge, a burnt pine outside Cinderworks.

## PCG graphs for decoration

One graph per biome, `PCG_Decor_<Biome>`:

```
Landscape data -> Surface Sampler (points per m2) -> Density filter: layer weight of that biome > 0.5
  -> Difference: roads + 1 m, buildings + 50 cm, water, level discs of the locations
  -> Slope filter (grass < 35, flowers < 25, ferns 0 to 40)
  -> Transform: random turn, scale 0.8 to 1.2, 5 degrees tilt
  -> Static Mesh Spawner, weights from the species table, instanced, no collision
```

Runtime generation within 60 m on PC and 30 m on phones, so nothing is stored in the level.

## Meshes

| | Triangles near | LODs | Phone |
|---|---|---|---|
| Tree | Nanite on PC, 12k source | 4 for phones: 4k, 1.5k, 500, picture card | Card beyond 80 m |
| Shrub | 1.5k | 3 | Card beyond 40 m |
| Grass clump | 60 | 2 | Off on low |
| Rock | Nanite, 8k source | 3: 2k, 600, 150 | - |

The trunk is the collision: one capsule, the same on all LODs, and within 5 cm of what is seen. The crown has none.

**Wind:** vertex shader, `MPC_UC.Wind` (0 to 1). Trunk sway 4 cm, branch 10 cm, leaf flutter 2 cm at full strength. Off beyond 60 m. Under 15 cm in all, so cover does not move away from its collision.

**Between camera and player:** leaves read `ViewTunnelStart` and `ViewTunnelEnd` and dither away within 70 cm of that line (see [materials.md](../art/materials.md)).

## Acceptance

- [ ] The same cover on Low and Epic: take two pictures from one place and compare
- [ ] A prone-height shape at 80 m is equally visible on PC and phone
- [ ] Every tree gives timber, every rock stone
- [ ] `stat foliage` and GPU times written into the table in [README](README.md)
