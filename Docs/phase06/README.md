# Phase 06: terrain and world

**Status.** The map layout, heightmap, masks and layout tables are generated and checked here. The sky, map screen, plants and greybox island are C++ that has never been compiled. The landscape material, water shaders, road meshes and foliage need Unreal and artists.

| Topic | Page | State |
|---|---|---|
| Terrain, import, erosion graph | [terrain.md](terrain.md) | Generator tested; import is a manual step |
| Ground material | [landscape_material.md](landscape_material.md) | Specification |
| Sea, river, lakes | [water.md](water.md) | Swimming rules tested; looks are a specification |
| Roads, bridges, tunnels | [roads.md](roads.md) | Paths generated; meshes are a specification |
| Plants | [vegetation.md](vegetation.md) | Cover placement tested; art is a specification |
| Day, night, weather | `World/UCSky.*`, `Rules/Sky.h` | Rules tested; actor written |
| Locations | [macro layout](../design/macro_layout.md) and [14 sheets](../design/poi_sheets/obsidian_harbor.md) | Generated |
| Map, compass, pings | `UI/UCMapView.cpp`, `Rules/Map.h` | Rules tested; drawing written |

## One source for the world

`Content-Data/world/layout.json` and `buildings.json` describe the island once. After a change run:

```bash
python3 Tools/world/gen_world.py
```

That rewrites the preview heightmap, pictures, road list, location sheets and `Rules/WorldTable.h`, which the game reads. `--check` fails when something is out of date and runs in `Tools/test_all.sh`.

## Performance plan

Budgets come from [phase 23](../phases/23_optimisation.md). Nothing has been measured yet. Fill this table on real machines, standing in the middle of Obsidian Harbor, Quiet Pines and Cinderworks, then looking across the map from Ironhold.

| Part | PC budget (GPU) | Phone budget (GPU) | Measured |
|---|---|---|---|
| Landscape | 1.5 ms | 2.0 ms | - |
| Plants and grass | 2.5 ms | 3.0 ms | - |
| Water | 1.0 ms | 0.8 ms | - |
| Sky, clouds, fog | 1.5 ms | 0.5 ms | - |
| Shadows | 3.0 ms | 2.5 ms | - |
| Buildings and props | 3.0 ms | 5.0 ms | - |

Tools: `stat gpu`, `stat scenerendering`, `profilegpu`, Unreal Insights.
