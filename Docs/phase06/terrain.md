# Terrain

## Make the full-size files

```bash
python3 Tools/world/gen_world.py --size 8129
```

Results are in `Build-Output/world`, which Git ignores: the heightmap `aurelia_8129.r16`, eight layer weights `aurelia_layer_*.png`, and masks for slope and river. At every point the eight weights add up to 255.

## Import into Unreal

1. Landscape mode, **Import from File**, `aurelia_8129.r16`, size 8129 x 8129.
2. Section size **127 x 127 quads**, sections per component **1 x 1**, components **64 x 64**. 64 x 127 + 1 = 8129.
3. Scale X and Y **30.757874** (250,000 cm / 8,128 quads), scale Z **100**. Location X and Y **-125000**, Z **0**.
4. Height 32768 is sea level and one metre is 128 steps, so Z 0 in the level is the sea surface.
5. Turn on World Partition, cells of 128 m. Streaming distance 768 m on PC, 384 m on phones.
6. Add the eight layers named below and import the matching picture for each.

Check after the import: Obsidian Harbor (0, 83000) must be 9.4 m high, Ironhold (4000, -76000) 46.4 m. If the island is mirrored, the Y axis was flipped on import.

On a real landscape the tunnels must follow the ground. The greybox is flat, so its tunnels lie at -12 m everywhere. Place each tunnel piece at ground height minus 12 m and keep slopes under 10%.

## Erosion pass

The generator gives correct positions, roads and slopes, with simple noise for detail. For the final look run it through Gaea or World Machine. Both need a paid licence above their free size.

```
File (aurelia_8129.r16)
 ├─ Mask: locations + roads (layer_road, and a disc for each row of aurelia_pois.csv) ── Blur 12 m ── Invert ─┐
 ├─ Mountain branch: Select height > 60 m ── Warp 30 m ── Erosion (duration 0.35, rock softness 0.3) ──┐      │
 ├─ Mesa branch: disc at (740, 470) r 290 ── Strata (6 layers, 3 m) ── Thermal (angle 38) ─────────────┤      │
 └─ Lowland branch ── Erosion (duration 0.12, large scale) ─────────────────────────────────────────────┤      │
                                                          Combine (max, ratio 0.5) ── Combine with File, mask ◄┘
                                                                    ├─ Export height R16
                                                                    └─ Flow, Wear, Deposit ── export masks 8129
```

The mask is essential: inside locations and on roads the height must stay as generated, or buildings will float. Use `Flow` to darken the rock layer, `Deposit` to add sand and gravel below cliffs, `Wear` for bare rock on ridges.

## Acceptance

- [ ] `python3 Tools/world/gen_world.py --check` passes (level pads, road slope up to 13%, at least 85% walkable, sea at all edges, landmarks visible)
- [ ] After erosion every location disc is still level within 1 m
- [ ] No visible 16-bit steps on the beach in low light
- [ ] A player can walk the whole ring road without jumping
- [ ] All 14 landmarks can be seen from 500 m in at least 40% of directions
