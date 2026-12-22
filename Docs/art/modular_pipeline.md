# Modular building kit

The layouts already exist: `Rules/Layout.h` turns each of the 73 building types into walls, floors, stairs, doors, windows and loot places. The greybox draws them as boxes. The kit replaces the boxes piece by piece, so **a kit piece must fill the same space as its box**.

## Sizes

| Piece | Size in cm | Pivot |
|---|---|---|
| Wall, window wall, door wall | 400 x 20 x storey height (300, up to 600 in halls) | Lower left corner, middle of the thickness |
| Floor, ceiling | 400 x 400 x 20 | Lower left corner, top face at Z 0 |
| Stair | 400 x 400 x 300 (800 long when a storey is 4 m or higher), 15 visible steps of 20 cm over one sloped collision shape | Lower left corner |
| Roof, flat or pitched | 400 x 400 | Lower left corner |
| Pillar | 40 x 40 x 300 | Middle of the foot |
| Door opening | 120 x 230; garage 320 x 300 | - |
| Window opening | 180 x 120, sill at 100 | - |

Grid 100 cm, snap rotation 90°. Player construction uses the same 400 x 300 module. The doorway lets a 44 cm wide, 176 cm tall capsule and the camera through. A crouched player is hidden below a window sill.

## Names

`SM_<Set>_<Type>_<Name>_<NN>`: `SM_City_Wall_Render_01`. Sets: City, House, Farm, Forest, Industry, Military, Resort, Desert, Mountain, Coast, Metro. Types: Wall, Floor, Door, Window, Stair, Roof, Pillar, Trim, Prop, Hero.

## Pieces per set

| Type | Number | Which |
|---|---|---|
| Wall | 6 | Plain, half height, end, inner corner, outer corner, damaged |
| Window, door | 4 + 4 | Single, double, wide, boarded; plain, double, garage, broken |
| Floor, stair, roof | 3 + 2 + 5 | Plain, edge, hole; straight, railing; flat, edge, slope, ridge, gable |
| Pillar, trim | 2 + 4 | Square, round; cornice, base, edge, gutter |

30 pieces x 11 sets = 330 meshes. Order: City, House, Industry, Farm, then the others.

## From Blender to the game

1. Metres in Blender, Y forward, scale applied, pivot at the corner given above.
2. UV 0 on the trim sheet of the set at 10.24 px per cm. UV 1 is made by Unreal for light maps on phones.
3. Vertex colours: red dirt, green rust or moss, blue random per piece.
4. Collision: boxes named `UCX_<mesh>_00`. Walls need one box, window walls four. Never *use complex as simple*.
5. Export FBX, one piece per file, into `Art-Source/Kit/<Set>/`.
6. `py Tools/unreal/validate_art.py --import "<folder>"` imports and checks names, sizes, pivots, triangles, materials and collision. Its limits are in `Tools/art/mesh_rules.py`.

**Detail levels.** PC: Nanite on everything except glass. Phones: LOD 1 at 50% and LOD 2 at 15% of the triangles, changing at 20 and 60 m.

**Far away.** One HLOD layer per location, merged and simplified to 5%, from 256 m. Towers of Obsidian Harbor also get one picture card each from 900 m.

## Order of work at a location

1. Walk the greybox with four players. Fix routes there, not in art.
2. Replace walls and floors of one building type, compare its collision with the greybox, then use it everywhere.
3. Add trims and decals, then props from the [prop list](props.md), then light.
4. Fill in the [interior checklist](interiors.md) and the [asset review](asset_review_checklist.md).

## Regions

| Place | Fighting | What must stay true |
|---|---|---|
| Obsidian Harbor | High | 6 towers, 4 apartment blocks, 12 shops. Streets 12 m wide with a car or stall every 25 m. Every shop has a back door to the alley. Two subway stairs |
| Cinderworks, Ironhold, Understation, Sunspire | High | At least 2 high and 2 low routes each (listed in their sheets). No roof without two ways up |
| Maple Hollow, Goldfield, Quiet Pines, Gullwing, Copperline | Low | Houses 18 m or more apart. Fields and lanes need a wall, ditch or hay bale every 20 m |
| Frostveil, Dustwind, Starfall, Stillwater | Medium | One strong sniper place each, always with a blind side |

### Shop signs for Obsidian Harbor

Our own names; check each as a trademark before release: Tide & Crumb (cafe), Mendwell (pharmacy), Coil Room (electronics), Basket Nine (grocery), Warm Corner (bakery), Dog-Ear (bookshop), Straight Seam (tailor), Nail & Knot (hardware), Lucky Tentacle (arcade), Stem (florist), Clean Edge (barber), Plate Twelve (diner).

### Night light

The sky manager switches every light with the component tag `UCNightLight`. Street lamps 2,700 K every 20 m on alternating sides, shop windows 3,200 K, signs in one colour each. Only 8 shadow-casting lights within 50 m. A street may be moody, but a player in it must stay visible against the ground: at least 5 lux on the road.
