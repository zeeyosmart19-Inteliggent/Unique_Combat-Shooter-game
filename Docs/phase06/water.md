# Water

## What the game uses

The server decides who swims from `UCRules::FWaterMap` (`Rules/Traversal.h`): one sea level, ellipses for lakes, a line of points for the river with width and current. It never asks the client or the water plugin. The looks below may therefore change freely, as long as the surface height stays the same within 10 cm.

| Body | Surface | Built with |
|---|---|---|
| Sea | 0 m | One ocean body, waves at most 25 cm high near land so nobody hides in a trough |
| Veilwater | 48 m down to 0 | River spline through the points in `layout.json`; width and current from the same list |
| Lake Mirren | 13 m | Lake body |
| Stillwater Reservoir | 42 m | Lake body, ends at the dam |

Set the bodies so that they do **not** carve the landscape: the riverbed is already in the heightmap.

## Shading

| Part | PC | Phone |
|---|---|---|
| Colour | Absorption by depth: clear to 1 m, teal at 3 m, dark green-blue at 8 m | Two colours by depth from a baked picture |
| Surface | 2 wave normals moving against each other, plus flow map on the river | 1 normal map, two speeds |
| Shoreline | Foam where depth < 40 cm, animated by a noise texture; wet sand layer behind it | Foam stripe in the baked picture |
| Refraction | Yes, strength 0.15 | No |
| Reflection, high | Lumen reflections | Sky only |
| Reflection, medium | Screen space with sky as fallback | Sky only |
| Reflection, low | Sky only | Sky only |
| Caustics | Light function on the sea floor down to 6 m | Off |
| Rapids | Niagara spray at points where the river falls more than 5% | 1 sprite emitter |

**Fair play:** a player 1.5 m under water must be equally visible on every setting. Phones therefore use less, not more, opacity. Check with the 100 m silhouette test.

## Under water

`Character/UCTraversalEffects.cpp` already adds the tint and the blur, and the sounds `Water_Splash`, `Water_Under`, `Water_Surface` and `Water_Bubbles` are called. An artist has to make them.

## Sound zones

| Zone | Where | Content |
|---|---|---|
| Surf | Coast line, spline emitter 40 m wide | Slow waves; gulls by day |
| River calm | River where it falls under 2% | Soft flow |
| Rapids | River where it falls over 5%, and below the dam | Loud, hides footsteps within 15 m |
| Lake | Shore of both lakes | Small laps, frogs at night |
| Under water | Camera below the surface | Low-pass 800 Hz on everything else |

## Acceptance

- [ ] The swimming line and the visible surface match within 10 cm at 10 places on each body
- [ ] The river carries a floating player 1.8 m/s downstream on server and client
- [ ] No weapon fires under water; bodies rise to the surface
- [ ] Water stays inside its GPU budget at Obsidian Harbor
