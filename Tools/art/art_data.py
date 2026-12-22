#!/usr/bin/env python3
"""Master materials and the prop list: the one source for Tools/unreal/build_materials.py and for the tables in Docs/art.
Usage: art_data.py [--check]"""
import pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
# (name, kind, default, what it does). Kinds: t texture, n normal map, m mask, s scalar, v colour, b switch.
BASE = [("BaseColor", "t", None, "Colour without light or shadow in it"), ("Normal", "n", None, "DirectX direction (green down)"), ("ORM", "m", None, "R occlusion, G roughness, B metal"), ("Tint", "v", (1, 1, 1), "Multiplies the colour"), ("RoughnessScale", "s", 1.0, "Multiplies roughness")]
WEATHER = [("WetResponse", "s", 1.0, "How much rain darkens and smooths it; 0 indoors")]
MASTERS = {
    "M_Arch_Master": ("Walls, floors, trim. Reads the trim sheet", BASE + WEATHER + [("DirtAmount", "s", 0.3, "Dirt from the vertex colour red"), ("DirtColor", "v", (.16, .13, .1), "Colour of that dirt"), ("TilingCm", "s", 400.0, "World size of one texture repeat"), ("UseWorldUV", "b", False, "World aligned instead of mesh UV")]),
    "M_Glass_Master": ("Window and shop glass", [("Tint", "v", (.75, .88, .9), "Colour seen through"), ("Opacity", "s", .25, "At a right angle; more at the edge"), ("Roughness", "s", .08, "Frosted above 0.4"), ("CrackAmount", "s", 0.0, "0 whole, 1 about to break"), ("Cracks", "m", None, "Crack pattern"), ("InteriorBrightness", "s", 0.0, "Lit windows at night, on facades nobody can enter")]),
    "M_Metal_Master": ("Beams, rails, machines", BASE + WEATHER + [("RustAmount", "s", .2, "Rust from vertex colour green"), ("RustColor", "v", (.32, .12, .05), "Colour of the rust"), ("PaintColor", "v", (.5, .5, .5), "Paint over the metal"), ("PaintCover", "s", 1.0, "0 bare, 1 fully painted")]),
    "M_Wood_Master": ("Planks, furniture, trees cut to boards", BASE + WEATHER + [("GrainStrength", "s", 1.0, "Strength of the normal map"), ("StainColor", "v", (1, 1, 1), "Stain over the grain"), ("SunBleach", "s", 0.0, "Greys faces that point up")]),
    "M_Concrete_Master": ("Roads, bunkers, dams", BASE + WEATHER + [("CrackAmount", "s", .2, "Crack mask strength"), ("Cracks", "m", None, "Crack pattern"), ("EdgeChips", "s", .3, "Light edges from vertex colour red"), ("MossAmount", "s", 0.0, "Moss on faces that point up")]),
    "M_Weapon_Master": ("All weapons", BASE + [("WearAmount", "s", .2, "Bare metal on edges from the mask"), ("Masks", "m", None, "R rarity inlay, G wear, B light parts"), ("RarityColor", "v", (.7, .7, .7), "Set by the game"), ("RarityPulse", "s", 0.0, "Set by the game: 1 for epic and above"), ("LightColor", "v", (1, .6, .2), "Colour of the light parts"), ("LightStrength", "s", 2.0, "0 turns them off")]),
}
# MPC: shared by every material. The game writes them each frame (UCMaterialParams).
COLLECTION = {"scalars": {"Wetness": 0.0, "Wind": .2, "Night": 0.0, "Cloud": .2, "Sand": 0.0}, "vectors": {"ViewTunnelStart": (0, 0, -1e6), "ViewTunnelEnd": (0, 0, -1e6)}}
PROPS = {   # building style: (what happened there, {room: props})
    "city": ("People left in the middle of a working day: cups half full, a window display half changed.", {
        "Shop floor": "till counter, curved display shelf, wire basket stack, price board with blank cards, window dummy with coat, hanging sign bracket, refrigerated case, spinning card rack, step ladder, door mat with tide pattern",
        "Cafe and diner": "copper coffee press, cake dome, high stool, booth seat, menu slate, sugar pot set, tray trolley, pendant lamp, bread crate, dish rack",
        "Bookshop and tailor": "rolling ladder, book pile low, book pile high, reading lamp, map chest, cutting table, thread wall, pattern roll bin, pressing board, button cabinet",
        "Arcade and electronics": "original arcade cabinet, claw machine, change machine, radio stack, repair bench, cable drum small, loudspeaker tower, neon fish sign, token cup, broken screen",
        "Office": "desk with drawers, folding chair stack, paper tray tower, water cooler, plan table, whiteboard with storm paths, filing cabinet, desk lamp, coat stand, potted fern",
        "Flat": "sofa two seat, low table, bed single, bed double, kitchen unit, stove, fridge, wardrobe, bath tub, drying rack",
        "Street and station": "tram bench, ticket gate, newspaper box, bollard, street lamp, litter bin, bicycle stand, awning frame, vending machine, route map pillar"}),
    "resort": ("A closing party was packed up too late: paper lanterns still hang over the pool.", {
        "Lobby and rooms": "reception desk, luggage trolley, key wall, rattan chair, folding screen, shell lamp, towel pile, ceiling fan, mini fridge, balcony rail planter",
        "Beach and pool": "sun lounger, parasol, pool ladder, surfboard rack, ice cream cart, lantern string, volleyball net, rescue board, paddle boat shell, cocktail bar mat"}),
    "house": ("Each house tells one small story: a chess game, a half-packed suitcase, a birthday table for four.", {
        "Living and sleeping": "wing chair, knitted rug, record player, family shelf, chess table, toy train loop, bunk bed, open suitcase, wall clock, piano upright",
        "Kitchen and garage": "pantry shelf, enamel pot set, birthday table, bread oven, tool wall, car jack, paint tin pile, bicycle, garden hose reel, work bench"}),
    "farm": ("The harvest was brought in and never sold: full sacks, an empty truck, a note on the barn door.", {
        "Barn and shed": "round hay bale, square hay bale, feed trough, milk can, wheelbarrow, scythe rack, seed sack pile, grain auger, horse tack, pulley hoist",
        "Yard and field": "scarecrow in a raincoat, water pump, picket fence, beehive, pumpkin crate, egg basket, tractor wheel, irrigation wheel, wood pile, mill stone"}),
    "forest": ("The rangers tracked an animal that they could not name; the sketches get larger along the wall.", {
        "Cabin and station": "iron stove, snow shoe pair, track sketch board, lantern hook, cot, canoe on trestles, specimen jars, radio set, rope coil, axe block",
        "Outside": "fire pit, log bench, trail sign, bear-proof box, tent patched, lookout telescope, bird house, woodshed, boot scraper, rain barrel"}),
    "industrial": ("The shift clock stopped at 14:06. Everyone clocked out, except for card 211.", {
        "Hall": "press machine, conveyor unit, ladle on rails, gear pallet, chain hoist, control desk, pipe bend set, valve wheel, safety cage, cooling tank",
        "Yard and office": "shipping box closed, shipping box open, forklift parked, oil drum, cable drum large, time clock, locker row, hard hat rack, scale platform, spoil skip"}),
    "military": ("They kept logging storms after the order to leave. The last entry ends in the middle of a word.", {
        "Barracks and command": "field bed, foot locker, map table lit, chart wall, field phone, signal lamp, ration box, boot row, shower stall, code machine",
        "Base": "sandbag wall, concrete block, hedgehog barrier, camouflage net frame, fuel bladder, mast trailer, floodlight, checkpoint boom, tool crate long, target dummy"}),
    "desert": ("Two digging teams worked against each other; their flags stand on either side of the same wall.", {
        "Dig and market": "sieve table, clay jar small, clay jar large, broken column, carpet roll, shade sail, spice tray, sun dial, brush kit, dig marker flag",
        "Outpost": "water cart, camel saddle, wind turbine small, solar panel tilt, satellite dish small, jerry can, folding cot, sun hat rack, sand fence, lantern brass"}),
    "mountain": ("The cable stopped with one cabin out. Somebody left soup on the stove for whoever was in it.", {
        "Station and lodge": "ski rack, boot dryer, fondue table, log fire, cabin seat, cable drum winch, first aid sledge, frost window frame, fur throw, soup pot",
        "Laboratory": "ice core shelf, star chart, lens grinding bench, sample fridge, hood, specimen scale, analog recorder, orrery, gas bottle rack, whiteboard with formulas"}),
    "coast": ("The keeper counted ships every day. The last page counts backwards.", {"Lighthouse": "lamp lens, log book desk, spiral rail, oil cabinet, hammock, fog horn, net pile, lobster pot, oar rack, ship in a bottle"}),
}


def tables():
    kind = {"t": "texture, sRGB", "n": "normal map", "m": "mask, linear", "s": "number", "v": "colour", "b": "switch"}; out = ["# Master material parameters", "", "Generated by `python3 Tools/art/art_data.py`. Edit that file, not this one. Meaning and use: [materials.md](materials.md).", ""]
    for name, (use, params) in MASTERS.items():
        out += [f"## {name}", "", f"{use}.", "", "| Parameter | Kind | Default | Use |", "|---|---|---|---|"] + [f"| `{p}` | {kind[k]} | {'-' if d is None else d} | {w} |" for p, k, d, w in params] + [""]
    out += ["## MPC_UC", "", "Shared values, written by the game: " + ", ".join(f"`{n}`" for n in [*COLLECTION['scalars'], *COLLECTION['vectors']]) + ".", ""]
    return "\n".join(out)


def props():
    n = sum(len(v.split(", ")) for _, rooms in PROPS.values() for v in rooms.values())
    out = ["# Prop list", "", "Generated by `python3 Tools/art/art_data.py`. Edit that file, not this one.", "", f"{n} unique props, all original designs. None is modelled yet. Placement rules: [interiors.md](interiors.md).", ""]
    for style, (story, rooms) in PROPS.items():
        out += [f"## {style.capitalize()}", "", f"**Story cluster:** {story}", ""] + [f"- **{r}:** {v}." for r, v in rooms.items()] + [""]
    return "\n".join(out)


def problems():
    bad = []; names = [p for _, rooms in PROPS.values() for v in rooms.values() for p in v.split(", ")]
    bad += [f"prop listed twice: {p}" for p in sorted({p for p in names if names.count(p) > 1})]
    if len(names) < 200: bad.append(f"only {len(names)} props, 200 are needed")
    import json; styles = {t["style"] for t in json.loads((ROOT / "Content-Data/world/buildings.json").read_text())["types"].values()}
    bad += [f"no props for building style {s}" for s in sorted(styles - set(PROPS))]
    for m, (_, ps) in MASTERS.items():
        ids = [p[0] for p in ps]; bad += [f"{m}: {i} twice" for i in ids if ids.count(i) > 1]
        bad += [f"{m}: {p} needs a default" for p, k, d, _ in ps if k in "svb" and d is None]
    return bad


if __name__ == "__main__":
    bad = problems()
    for path, text in ((ROOT / "Docs/art/material_parameters.md", tables()), (ROOT / "Docs/art/props.md", props())):
        if "--check" in sys.argv: bad += [f"{path.name} is out of date: run Tools/art/art_data.py"] if not path.exists() or path.read_text() != text else []
        else: path.write_text(text)
    print("\n".join(bad) or f"art data is valid: {len(MASTERS)} master materials"); sys.exit(bool(bad))
