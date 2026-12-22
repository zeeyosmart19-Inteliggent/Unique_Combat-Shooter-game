"""Limits for art files, free of Unreal so that they can be tested. Used by Tools/unreal/validate_art.py. Limits are explained in Docs/art."""
import re
WEAPON_LODS = (30000, 10000, 5000, 2000)
WEAPON_SOCKETS = ("Muzzle", "Eject", "Magazine", "Sight", "Grip_L", "Laser", "Back")
NO_MUZZLE = {"Muzzle", "Eject", "Magazine", "Sight", "Laser"}   # close combat and thrown items have none of these
GRID = 100.0
KIT_SIZES = {"Wall": (400, None, 300), "Floor": (400, 400, None), "Door": (400, None, 300), "Window": (400, None, 300), "Stair": (400, 400, 300), "Roof": (400, 400, None), "Pillar": (None, None, 300)}
KIT_TRIS = {"Wall": 800, "Floor": 400, "Door": 1500, "Window": 1500, "Stair": 1800, "Roof": 1200, "Pillar": 600, "Trim": 500, "Prop": 3000, "Hero": 60000}


def weapon(m):
    """m: name, tris per LOD, sockets, materials, texture (largest side), length in cm. Returns problems."""
    bad = []; n = m["name"]
    if not re.fullmatch(r"SK_Weapon_\d{1,2}_[A-Z][A-Za-z0-9]+", n): bad.append("name must be SK_Weapon_<item id>_<Name>")
    if len(m["tris"]) < 4: bad.append(f"{len(m['tris'])} LODs, 4 are needed")
    bad += [f"LOD{i} has {t} triangles, limit {WEAPON_LODS[i]}" for i, t in enumerate(m["tris"][:4]) if t > WEAPON_LODS[i]]
    bad += [f"LOD{i} is not smaller than LOD{i - 1}" for i in range(1, len(m["tris"])) if m["tris"][i] >= m["tris"][i - 1]]
    need = set(WEAPON_SOCKETS) - (NO_MUZZLE if m.get("close") else set()); bad += [f"socket {s} is missing" for s in sorted(need - set(m["sockets"]))]
    if m["materials"] > 2: bad.append(f"{m['materials']} materials, at most 2")
    if m["texture"] > 2048: bad.append(f"texture of {m['texture']}, at most 2048")
    if not 8 <= m["length"] <= 160: bad.append(f"{m['length']:.0f} cm long: wrong scale?")
    return bad


def kit(m):
    """m: name, size (x, y, z), low corner, tris, materials, collision shapes, nanite, lightmap. Returns problems."""
    bad = []; hit = re.fullmatch(r"SM_([A-Z][a-z]+)_(Wall|Floor|Door|Window|Stair|Roof|Pillar|Trim|Prop|Hero)_[A-Z][A-Za-z0-9]*(_\d\d)?", m["name"])
    if not hit: return ["name must be SM_<Set>_<Type>_<Name>, type one of " + " ".join(KIT_TRIS)]
    kind = hit[2]
    for axis, want, got, low in zip("XYZ", KIT_SIZES.get(kind, (None,) * 3), m["size"], m["low"]):
        if want and abs(got / want - max(1, round(got / want))) * want > 1: bad.append(f"{axis} is {got:.1f} cm, must be a multiple of {want}")
        if want and abs(low / GRID - round(low / GRID)) * GRID > 1: bad.append(f"{axis} starts at {low:.1f} cm: pivot is off the {GRID:.0f} cm grid")
    if m["tris"] > KIT_TRIS[kind] and not m.get("nanite"): bad.append(f"{m['tris']} triangles, limit {KIT_TRIS[kind]} without Nanite")
    if m["materials"] > 3: bad.append(f"{m['materials']} materials, at most 3")
    if kind not in ("Trim",) and not m["collision"]: bad.append("no simple collision")
    return bad
