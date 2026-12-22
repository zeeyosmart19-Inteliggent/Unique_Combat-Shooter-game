# Roads

17 roads and one tunnel, 11.2 km. Lengths, slopes and curves are in the [macro layout](../design/macro_layout.md); exact points are in `Content-Data/world/aurelia_roads.json` as `[x, y, z, flag]` in metres, about every 10 m, with flag `b` on a bridge.

## From the list to a level

1. One `Landscape Spline` per road, control points every 60 m or closer in curves. Do not let splines change the height: the ground is already level.
2. Paint layer *Road shoulder* from the spline, 1.5 m wider than the road on each side.
3. Mesh pieces of 10 m: `SM_Road_Floor_Asphalt8`, `_Asphalt7`, `_Dirt6`. They read the ground's virtual texture along the outer 60 cm, so there is no hard edge.
4. Markings are decals on asphalt only: edge lines, a broken middle line (3 m line, 6 m gap), stop lines at junctions. The *Circuit* paints violet chevrons before each location; that sign is our own design.
5. Ditches: 60 cm deep, 1.2 m wide, only where the ground beside the road is level. A ditch is cover for a prone or crouched player, so leave a gap every 40 m.

## Bridge kit

| Kit | Used where | Pieces |
|---|---|---|
| Steel truss | Ring south-east and spur to Cinderworks, over the Veilwater | Deck 10 m, side frame 10 m, portal frame, pier, abutment, walkway under the deck |
| Concrete | Reserve for short gaps | Deck 10 m, parapet 4 m, pier, abutment |
| Wooden | Reserve for dirt roads and footpaths | Deck 4 m, rail 4 m, trestle, rope post |

Every bridge needs a second way across within 120 m (ford, walkway below or swim), or it becomes a trap. Side frames are open enough to shoot through.

## Tunnel

`northline_tunnel`, 270 m from Frostveil Pass to the observatory. 8 m wide, 5.5 m high, emergency lamps every 15 m, two side niches per 50 m as cover, one service door half way.

## Props along the road (PCG)

Sample the spline, keep 1 m from the edge, then: posts every 25 m, signs 60 m before a junction, rails where the ground falls more than 3 m within 4 m, abandoned vehicles every 250 to 400 m (static; drivable ones come from `WorldVehicles`), litter only within 150 m of a location. Use seed 20261220. Anything higher than 60 cm counts as cover and must be placed by the server's layout, not by PCG.

## Acceptance

- [ ] A sedan at full speed completes the ring without leaving the ground
- [ ] No step over 3 cm where pieces meet
- [ ] Junctions have no overlapping faces that flicker
