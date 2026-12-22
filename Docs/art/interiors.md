# Interiors

Props are in the [prop list](props.md). Rooms, doors, stairs, crates and loot places come from `Rules/Layout.h`; its tests walk through all 73 building types and check that every room and loot place can be reached.

## Placing props

- Keep 120 cm free on every path between doors and stairs, and 80 cm in front of loot.
- Full cover 130 to 150 cm, half cover 80 to 100 cm. Nothing between 100 and 130 cm: players cannot tell whether it protects them.
- At most 3 pieces of cover in a small room (4 x 4 m), 8 in a hall.
- Props lower than 30 cm have no collision.
- Loot lies on tables or floors in the open, never inside a prop.
- Tell one story per building with a cluster of 5 to 8 props near the way most people enter.

## Light

| Place | Colour | Brightness on the floor | Notes |
|---|---|---|---|
| Flats and houses | 2,700 K | 80 lux | One lamp on per room; windows do the rest |
| Shops | 3,500 K | 200 lux | Brightest over the loot shelf |
| Factory | 4,500 K | 60 lux | Pools of light, orange glow at the furnaces |
| Military | 5,500 K | 100 lux | Hard light from above |
| Understation | 3,000 K and green exit lamps | 40 lux | No corner darker than 5 lux |

Lumen on PC. Phones use baked light in cells of 2 m. Nobody may be invisible in the dark: test a dark outfit in the darkest corner at default brightness.

## Echo

| Zone | Buildings | Decay | Wet | Outside sound through walls |
|---|---|---|---|---|
| Small soft room | Flats, houses, cabins, hotel rooms | 0.4 s | 10% | Low-pass 1.2 kHz |
| Small hard room | Kitchen, bath, shops | 0.7 s | 18% | 1.5 kHz |
| Large hall | Factory, warehouse, hangar, barn | 2.2 s | 25% | 2.5 kHz |
| Concrete | Bunkers, stairwells | 1.6 s | 25% | 600 Hz |
| Tunnel | Understation | 2.8 s | 30% | 400 Hz |
| Dome | Observatory, lighthouse | 3.0 s | 20% | 1.5 kHz |

Direct footsteps always stay louder than their echo, or players lose the direction. Zones are *Audio Volumes* placed by hand; no code reads them yet.

## Limits

| | PC | Phone |
|---|---|---|
| Draw calls per visible building | 60 | 20 |
| Props per room | 40 | 15 (decoration is hidden, cover stays) |
| Interior seen from outside | from 60 m | from 30 m |
| Moving lights per building | 4 | 0 |

Small decoration switches off with distance. Cover never does.

## Checklist for each building type

Copy once per type. 73 types.

- [ ] Enter by every door and leave by another; at least two exits, or a ladder and a drop
- [ ] Walk every stair with the camera on both shoulders; it never shows the inside of a wall
- [ ] Every crate and every loot place can be reached and is visible from a doorway
- [ ] No place where a player stands safely with only one angle to attack
- [ ] Jump and climb on every prop: no way out of the map or into a closed space
- [ ] Place player walls inside: they fit the grid
- [ ] Break every window; shots pass afterwards on all clients
- [ ] The server's collision matches: 4 players, 150 ms delay, no pulling back at doors
- [ ] Story cluster present, no real brands, no text that gives a real address
- [ ] Draw calls and light limits measured: ____ / ____

Types: the names are in `Content-Data/world/buildings.json`.
