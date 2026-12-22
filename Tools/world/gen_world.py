#!/usr/bin/env python3
"""UNIQUE COMBAT - Phases 06-07. Turns Content-Data/world/layout.json and buildings.json into everything that needs to agree:
terrain, layer masks, roads, the game's world table, the map picture and the documents.

  python3 Tools/world/gen_world.py               quick: 1009 px terrain, all tables and documents (seconds)
  python3 Tools/world/gen_world.py --size 8129   full Unreal landscape plus layer masks into Build-Output/world (about 1 GB of memory)
  python3 Tools/world/gen_world.py --check       fails when the committed files are not what the layout produces
"""
import argparse, json, math, os, pathlib, random, shutil, subprocess, sys, tempfile
ROOT = pathlib.Path(__file__).resolve().parents[2]; DATA = ROOT / 'Content-Data/world'; CODE = ROOT / 'Game/Source/UniqueCombat/Rules/WorldTable.h'; DOCS = ROOT / 'Docs/design'
MODULE = 4.0

def curve(q, per=4):
    """Catmull-Rom through the river points, so it bends instead of turning."""
    out = []
    for i in range(len(q) - 1):
        a, b, c, d = q[max(0, i - 1)], q[i], q[i + 1], q[min(len(q) - 1, i + 2)]
        for k in range(per):
            t = k / per; s = [.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t ** 3) for n in (0, 1)]
            out.append([round(v, 2) for v in s + [b[2] + (c[2] - b[2]) * t, b[3] + (c[3] - b[3]) * t]])
    return out + [q[-1]]

def load():
    L = json.loads((DATA / 'layout.json').read_text())
    for r in L['rivers']: r['points'] = curve(r['points'])
    return L, json.loads((DATA / 'buildings.json').read_text())['types']

def spot(p): return p.get('mark', [p['x'], p['y']])   # where the landmark stands

def validate(L, T):
    e = []; P = L['pois']; ids = [p['id'] for p in P]
    if len(P) != 14 or len(set(ids)) != 14: e.append('14 different locations are required')
    for i, a in enumerate(P):
        if len(a['high']) < 1 or len(a['low']) < 2 or (a['contest'] == 'high' and len(a['high']) < 2): e.append(f"{a['id']}: needs high ground and two low routes")
        for b in P[:i]:
            if math.dist((a['x'], a['y']), (b['x'], b['y'])) < a['r'] + b['r'] + 60: e.append(f"{a['id']} and {b['id']} are too close")
        for n in a['buildings']:
            if n not in T: e.append(f"{a['id']}: unknown building {n}")
    if len(L['secrets']) != 8: e.append('8 secrets are required')
    for n, t in T.items():
        steps = t['floors'] - 1 + t['roof']
        if t['w'] == 1: continue
        if t['doors'] < 2: e.append(f'{n}: needs two entrances')
        if t['d'] < 3 or t['w'] < 3: e.append(f'{n}: at least 3 x 3 modules')
        if t['lift'] and (t['d'] < 4 or t['w'] < 4): e.append(f'{n}: a lift needs 4 x 4 modules')
        if steps and t['h'] >= 4 and t['d'] < 4: e.append(f'{n}: high storeys need 4 modules for the stairs')
    U = L['underground']; N = {n['id']: n for n in U['nodes']}; deg = {i: 0 for i in N}; nb = {i: [] for i in N}
    for a, b, *_ in U['links']:
        deg[a] += 1; deg[b] += 1; nb[a].append(b); nb[b].append(a)
        if N[a]['x'] != N[b]['x'] and N[a]['y'] != N[b]['y']: e.append(f'tunnel {a}-{b} must run straight along x or y')
    ent = [x[0] for x in U['entrances']]
    for i in N:
        if deg[i] + ent.count(i) < 2 and not N[i].get('dead_end'): e.append(f'{i} is a dead end but not marked as intended')
    seen = {ent[0]}; todo = [ent[0]]
    while todo:
        for j in nb[todo.pop()]:
            if j not in seen: seen.add(j); todo.append(j)
    if seen != set(N): e.append(f'unreachable rooms: {set(N) - seen}')
    if len(ent) < 5: e.append('five entrances are required')
    return e

CARS = []
def place(L, T):
    """Puts every building on its pad: no overlaps, a street between them, an open square in the middle."""
    out = []
    for k, p in enumerate(L['pois']):
        rng = random.Random(L['seed'] + k); todo = [n for n, c in p['buildings'].items() for _ in range(c)]; todo.sort(key=lambda n: (-T[n]['w'] * T[n]['d'], n)); boxes = []
        # Keep stairs to the underground free.
        for node, way, _, *off in L['underground']['entrances']:
            x0, y0, x1, y1 = ramp(L, node, way, *off); boxes.append(((x0 + x1) / 2 - p['x'], (y0 + y1) / 2 - p['y'], (x1 - x0) / 2, (y1 - y0) / 2))
        street = 9 if p['biome'] in ('city', 'industrial', 'military') else 7
        spots = sorted(((x, y) for x in range(-int(p['r']), int(p['r']) + 1, 4) for y in range(-int(p['r']), int(p['r']) + 1, 4)), key=lambda s: (math.hypot(*s) // 12, rng.random()))
        for n in todo:
            t = T[n]
            for x, y in spots:
                yaw = rng.choice((0, 90, 180, 270)); w, d = t['w'] * MODULE / 2, t['d'] * MODULE / 2
                if yaw % 180: w, d = d, w
                if math.hypot(abs(x) + w, abs(y) + d) > p['r'] * .97 or (abs(x) < w + 11 and abs(y) < d + 11): continue
                if any(abs(x - bx) < w + bw + street and abs(y - by) < d + bd + street for bx, by, bw, bd in boxes): continue
                boxes.append((x, y, w, d)); out.append(dict(poi=k, type=n, x=p['x'] + x, y=p['y'] + y, yaw=yaw)); break
            else: sys.exit(f"{p['id']}: no room for {n}; make the pad larger")
        for i in range(p['vehicles']):
            # Parking near the edge of the pad, with room to drive away.
            for x, y in sorted(spots, key=lambda s: (abs(math.hypot(*s) - p['r'] * .85) // 8, rng.random())):
                yaw = rng.choice((0, 90)); w, d = (4, 2.5) if yaw == 0 else (2.5, 4)
                if math.hypot(x, y) > p['r'] * .95 or any(abs(x - bx) < w + bw + 3 and abs(y - by) < d + bd + 3 for bx, by, bw, bd in boxes): continue
                boxes.append((x, y, w, d)); kind = 0 if p['biome'] in ('city', 'residential') else rng.choice((1, 1, 2)); CARS.append((p['x'] + x, p['y'] + y, yaw, kind)); break
            else: sys.exit(f"{p['id']}: no parking place")
    for l in L['lakes']: CARS.append((l['x'] + l['rx'] * .6, l['y'], 90, 3)); CARS.append((l['x'] - l['rx'] * .6, l['y'], 90, 3))
    return out

def ramp(L, node, way, off=0):
    n = next(q for q in L['underground']['nodes'] if q['id'] == node); run = 24; hw = 2.5
    x, y = n['x'] + (off if 'y' in way else 0), n['y'] + (off if 'x' in way else 0)
    if way[1] == 'x': return (n['x'] + n['w'] / 2, y - hw, n['x'] + n['w'] / 2 + run, y + hw) if way[0] == '+' else (n['x'] - n['w'] / 2 - run, y - hw, n['x'] - n['w'] / 2, y + hw)
    return {'+y': (x - hw, y + n['d'] / 2, x + hw, y + n['d'] / 2 + run), '-y': (x - hw, y - n['d'] / 2 - run, x + hw, y - n['d'] / 2)}[way]

def terrain(L, size, out, masks):
    cc = os.environ.get('CXX', 'clang++' if shutil.which('clang++') else 'g++')
    with tempfile.TemporaryDirectory() as tmp:
        exe = f'{tmp}/terrain'; subprocess.run([cc, '-std=c++17', '-O2', '-ffp-contract=off', '-pthread', '-o', exe, str(ROOT / 'Tools/world/terrain.cpp'), '-lz'], check=True)
        P = {p['id']: p for p in L['pois']}; t = [f"size {size} {L['width_m']} {L['seed']}"]
        t += [f"poi {p['id']} {p['biome']} {p['x']} {p['y']} {p['r']}" for p in L['pois']] + [f"mark {p['id']} {spot(p)[0]} {spot(p)[1]} {p['height']}" for p in L['pois']]
        t += [f"lake {l['x']} {l['y']} {l['rx']} {l['ry']} {l['surface']} {l['depth']}" for l in L['lakes']] + ['river ' + ' '.join(str(v) for q in r['points'] for v in q) for r in L['rivers']]
        for r in L['roads'] + [L['road_tunnel']]: t.append(f"road {r['id']} {r['type']} {r['w']} " + ' '.join(f"{P[v]['x']} {P[v]['y']}" if isinstance(v, str) else f'{v[0]} {v[1]}' for v in r['via']))
        pathlib.Path(tmp, 'in.txt').write_text('\n'.join(t)); out.mkdir(parents=True, exist_ok=True); subprocess.run([exe, f'{tmp}/in.txt', str(out), '1' if masks else '0'], check=True)
    m = dict(poi={}, mark={}, road=[], land=None)
    for line in (out / 'measured.txt').read_text().splitlines():
        k, *v = line.split()
        if k == 'poi': m['poi'][v[0]] = (float(v[1]), float(v[2]))
        elif k == 'mark': m['mark'][v[0]] = (float(v[1]), float(v[2]))
        elif k == 'land': m['land'] = [float(x) for x in v]
        elif k == 'road': m['road'].append(dict(id=v[0], type=v[1], w=float(v[2]), length=float(v[3]), grade=float(v[4]), radius=float(v[5]), bridges=int(v[6]), slope=float(v[7]), points=[q.split(',') for q in v[8:]]))
    (out / 'measured.txt').unlink(); return m

def checks(m):
    e = [f'{k}: pad varies {v[1]} m' for k, v in m['poi'].items() if v[1] > 1] + [f"{r['id']}: {r['grade']}% steep" for r in m['road'] if r['type'] != 'tunnel' and r['grade'] > 13] + [f"{r['id']}: ground {r['slope']} degrees" for r in m['road'] if r['slope'] > 45] + [f"{r['id']}: curve radius {r['radius']} m" for r in m['road'] if r['radius'] < 12]
    e += [f'{k}: landmark is seen from only {v[1]}% of directions' for k, v in m['mark'].items() if v[1] < 40]
    land, walk, top, low, edge = m['land']
    if top > 250 or low < -250: e.append('heights do not fit 16 bits')
    if edge >= 0: e.append('the map edge is not sea')
    if walk < 85: e.append(f'only {walk}% of the land is walkable')
    return e

def table(L, T, B, m):
    names = list(T); cm = lambda v: round(v * 100); c = []
    w = c.append
    w('// Generated by Tools/world/gen_world.py from Content-Data/world. Do not edit. Centimetres, Z 0 = sea level.\n#pragma once\n#include <cstdint>\nnamespace UCRules {')
    w(f"constexpr double WorldWidth = {cm(L['width_m'])};")
    w('struct FWorldPoi { const char* Name; const char* Biome; double X, Y, Z, Radius; int Vehicles; const char* Landmark; double MarkX, MarkY, MarkHeight; };\ninline constexpr FWorldPoi WorldPois[] = {'); w(',\n'.join(f"\t{{\"{p['name']}\", \"{p['biome']}\", {cm(p['x'])}, {cm(p['y'])}, {cm(m['poi'][p['id']][0])}, {cm(p['r'])}, {p['vehicles']}, \"{p['landmark']}\", {cm(spot(p)[0])}, {cm(spot(p)[1])}, {cm(p['height'])}}}" for p in L['pois'])); w('};')
    w('struct FBuildingType { const char* Name; const char* Style; int W, D, Floors; double Storey; int Doors; double Open, Windows; bool bRoof, bLift, bWide; int Chests, Loot; };\ninline constexpr FBuildingType BuildingTypes[] = {')
    w(',\n'.join(f"\t{{\"{n}\", \"{t['style']}\", {t['w']}, {t['d']}, {t['floors']}, {t['h'] * 100}, {t['doors']}, {t['open']}, {t['win']}, {str(bool(t['roof'])).lower()}, {str(bool(t['lift'])).lower()}, {str(bool(t['wide'])).lower()}, {t['chests']}, {t['loot']}}}" for n, t in T.items())); w('};')
    w('struct FBuildingSpot { int16_t Poi, Type; int32_t X, Y; int16_t Yaw; };\ninline constexpr FBuildingSpot WorldBuildings[] = {'); w(',\n'.join('\t' + ', '.join(f"{{{b['poi']}, {names.index(b['type'])}, {cm(b['x'])}, {cm(b['y'])}, {b['yaw']}}}" for b in B[i:i + 6]) for i in range(0, len(B), 6))); w('};')
    w('/** Kind: 0 sedan, 1 off-road pickup, 2 quad, 3 speedboat. The match picks from these, up to its limit. */\nstruct FVehicleSpot { int32_t X, Y; int16_t Yaw, Kind; };\ninline constexpr FVehicleSpot WorldVehicles[] = {'); w(',\n'.join('\t' + ', '.join(f'{{{cm(x)}, {cm(y)}, {a}, {k}}}' for x, y, a, k in CARS[i:i + 8]) for i in range(0, len(CARS), 8))); w('};')
    w('struct FLakeData { double X, Y, RX, RY, Surface; };\ninline constexpr FLakeData WorldLakes[] = {' + ', '.join(f"{{{cm(l['x'])}, {cm(l['y'])}, {cm(l['rx'])}, {cm(l['ry'])}, {cm(l['surface'])}}}" for l in L['lakes']) + '};')
    w('struct FRiverData { double X, Y, Surface, Width; };\ninline constexpr FRiverData WorldRiver[] = {' + ', '.join(f'{{{cm(x)}, {cm(y)}, {cm(s)}, {cm(d)}}}' for x, y, s, d in L['rivers'][0]['points']) + f"}};\nconstexpr double WorldRiverFlow = {L['rivers'][0]['flow_cm_s']};")
    U = L['underground']; ids = [n['id'] for n in U['nodes']]
    w(f"constexpr double TunnelDepth = {cm(U['depth_m'])}, TunnelHeight = {cm(U['height_m'])};\nstruct FTunnelNode {{ const char* Name; const char* Kind; double X, Y, W, D; }};\ninline constexpr FTunnelNode TunnelNodes[] = {{"); w(',\n'.join(f"\t{{\"{n['name']}\", \"{n['kind']}\", {cm(n['x'])}, {cm(n['y'])}, {cm(n['w'])}, {cm(n['d'])}}}" for n in U['nodes'])); w('};')
    w('struct FTunnelLink { int A, B; const char* Kind; double Width; };\ninline constexpr FTunnelLink TunnelLinks[] = {' + ', '.join(f'{{{ids.index(a)}, {ids.index(b)}, "{k}", {cm(v)}}}' for a, b, k, v in U['links']) + '};')
    w('/** Way: 0 +X, 1 -X, 2 +Y, 3 -Y. Offset: sideways from the middle of that wall. */\nstruct FTunnelEntrance { int Node, Way; const char* Name; double Offset; };\ninline constexpr FTunnelEntrance TunnelEntrances[] = {' + ', '.join(f"{{{ids.index(a)}, {['+x', '-x', '+y', '-y'].index(b)}, \"{n}\", {cm(o[0]) if o else 0}}}" for a, b, n, *o in U['entrances']) + '};')
    w('struct FSecretSpot { const char* Name; double X, Y; };\ninline constexpr FSecretSpot WorldSecrets[] = {' + ', '.join(f"{{\"{s['name']}\", {cm(s['x'])}, {cm(s['y'])}}}" for s in L['secrets']) + '};')
    w('/** Road centre lines, about every 60 m, for the map and for vehicles. bBreak: first point of a road. */\nstruct FRoadPoint { float X, Y, Z; bool bBreak, bBridge; };\ninline constexpr FRoadPoint WorldRoads[] = {')
    pts = []
    for r in m['road']:
        q = r['points']; keep = [i for i in range(len(q)) if i % 6 == 0 or i == len(q) - 1]; pts += [f"{{{cm(float(q[i][0]))}, {cm(float(q[i][1]))}, {cm(float(q[i][2]))}, {'true' if i == 0 else 'false'}, {'true' if q[i][3] == 'b' else 'false'}}}" for i in keep]
    w(',\n'.join('\t' + ', '.join(pts[i:i + 5]) for i in range(0, len(pts), 5))); w('};\n}')
    return '\n'.join(c) + '\n'

def docs(L, T, B, m):
    out = {}; land, walk, top, low, edge = m['land']; gen = '<!-- Generated by Tools/world/gen_world.py. Edit Content-Data/world/layout.json instead. -->\n'
    d = [f"# Aurelia: macro layout\n\n{gen}\nMetres from the island centre. East is +x, south is +y, sea level is 0. In Unreal multiply by 100.\n", f"The map is {L['width_m'] / 1000} km wide with {land:.2f} km² of land. {walk:.1f}% of it is walkable (under 45°). Highest point {top:.0f} m, sea floor {low:.0f} m.\n",
         '## Regions\n\n| Region | Where | Look |\n|---|---|---|\n| Mountains | North-east, from (180, -820) to (940, -390) | Ridges, snow above 140 m |\n| Desert plateau | South-east, around (740, 470) | Level top at 45 m, steep edges with two road ramps |\n| Farmland | West, x below -420 | Almost level, field grid |\n| Forest | North-west, around (-480, -560) | Low hills, dense cover |\n| Coast | All round | Sand up to about 4 m height |\n| River | North-east to the south coast | See below |\n',
         '## Locations\n\n| Location | x | y | Height | Level radius | Level within | Landmark seen at 500 m |\n|---|---|---|---|---|---|---|']
    d += [f"| [{p['name']}](poi_sheets/{p['id']}.md) | {p['x']} | {p['y']} | {m['poi'][p['id']][0]:.1f} | {p['r']} | {m['poi'][p['id']][1]:.2f} m | {m['mark'][p['id']][1]:.0f}% of directions |" for p in L['pois']]
    d += ['\nThe last column counts terrain only; trees and buildings lower it. Picture: `Content-Data/world/aurelia_sightlines.png`.\n', '## Water\n\n| Water | Position | Surface | Depth |\n|---|---|---|---|'] + [f"| {l['name']} | ({l['x']}, {l['y']}), {2 * l['rx']} x {2 * l['ry']} m | {l['surface']} m | {l['depth']} m |" for l in L['lakes']]
    R = L['rivers'][0]; d += [f"| {R['name']} river | {R['points'][0][0]}, {R['points'][0][1]} to {R['points'][-1][0]}, {R['points'][-1][1]} | {R['points'][0][2]} to 0 m | 3 m, current {R['flow_cm_s'] / 100} m/s |\n", '## Roads\n\n| Road | Type | Width | Length | Steepest | Tightest curve | Bridges |\n|---|---|---|---|---|---|---|']
    kit = {'asphalt': 'concrete', 'dirt': 'wooden'}
    d += [f"| {r['id'].replace('_', ' ')} | {r['type']} | {r['w']:.0f} m | {r['length']:.0f} m | {r['grade']:.1f}% | {min(r['radius'], 999):.0f} m | {str(r['bridges']) + ' ' + ('steel truss' if r['length'] > 900 and r['type'] == 'asphalt' else kit.get(r['type'], '')) if r['bridges'] else '-'} |" for r in m['road']]
    d += [f"\nTotal {sum(r['length'] for r in m['road']) / 1000:.1f} km.\n", '## Secrets\n\n| Place | x | y | Clue | Way in |\n|---|---|---|---|---|'] + [f"| {s['name']} | {s['x']} | {s['y']} | {s['clue']} | {s['entry']} |" for s in L['secrets']]
    d += ['\n## Underground\n\n| Room | Kind | x | y | Size |\n|---|---|---|---|---|'] + [f"| {n['name']} | {n['kind']}{', dead end on purpose' if n.get('dead_end') else ''} | {n['x']} | {n['y']} | {n['w']} x {n['d']} m |" for n in L['underground']['nodes']]
    d += ['\nEntrances: ' + ', '.join(f"{e[2]} ({next(n['name'] for n in L['underground']['nodes'] if n['id'] == e[0])})" for e in L['underground']['entrances']) + '.']
    out[DOCS / 'macro_layout.md'] = '\n'.join(d) + '\n'
    for k, p in enumerate(L['pois']):
        mine = [b for b in B if b['poi'] == k]; chests = sum(T[b['type']]['chests'] for b in mine); loot = sum(T[b['type']]['loot'] for b in mine); area = math.pi * p['r'] ** 2; foot = sum(T[b['type']]['w'] * T[b['type']]['d'] * 16 for b in mine)
        s = [f"# {p['name']}\n\n{gen}\n{p['role']}. Expected fighting: **{p['contest']}**.\n", '| | |\n|---|---|', f"| Centre | x {p['x']}, y {p['y']}, height {m['poi'][p['id']][0]:.1f} m |", f"| Size | {2 * p['r']} m across, {100 * foot / area:.0f}% built |", f"| Buildings | {len(mine)} |", f"| Loot crates | {chests} |", f"| Floor loot spots | {loot} |", f"| Vehicle spawns | {p['vehicles']} |", f"| Cover | {p['cover']} |",
             f"\n## Landmark\n\n**{p['landmark']}**, {p['height']} m: {p['silhouette']}. Visible at 500 m from {m['mark'][p['id']][1]:.0f}% of directions before trees.\n", '## Routes\n', '- High: ' + '; '.join(p['high']), '- Low: ' + '; '.join(p['low']), f"- Open ground: {p['crossfire']}\n", '## Buildings\n\n| Type | Count | Footprint | Floors | Doors | Roof access | Crates each |\n|---|---|---|---|---|---|---|']
        for n, c in p['buildings'].items(): t = T[n]; s.append(f"| {n.replace('_', ' ')} | {c} | {t['w'] * 4} x {t['d'] * 4} m | {t['floors']} | {t['doors'] if t['w'] > 1 else 'ladder'} | {'yes' if t['roof'] else 'no'} | {t['chests']} |")
        s += ['\n## Expected heat map\n', f"Landings cluster on the tallest roof and the square. Expect most eliminations within {round(p['r'] * .6)} m of the centre, and later fights on the roads out. Compare with the `elimination` telemetry after the first play tests; no real data exists yet."]
        out[DOCS / 'poi_sheets' / f"{p['id']}.md"] = '\n'.join(s) + '\n'
    return out

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); ap.add_argument('--size', type=int, default=1009, choices=(1009, 2017, 4033, 8129)); ap.add_argument('--check', action='store_true'); ap.add_argument('--out'); a = ap.parse_args()
    L, T = load(); e = validate(L, T)
    if e: sys.exit('\n'.join(e))
    B = place(L, T); full = a.size > 1009; tmp = tempfile.mkdtemp(); out = pathlib.Path(tmp) if a.check else pathlib.Path(a.out or (ROOT / 'Build-Output/world' if full else DATA))
    m = terrain(L, a.size, out, full); e = checks(m)
    if e: sys.exit('\n'.join(e))
    if full: print(f'{a.size} x {a.size}: {out}'); return
    files = {CODE: table(L, T, B, m), **docs(L, T, B, m)}; files[DATA / 'aurelia_pois.csv'] = '---,X,Y,Z,FlatRadiusM\n' + ''.join(f"{p['name'].replace(' ', '_')},{p['x'] * 100},{p['y'] * 100},{round(m['poi'][p['id']][0] * 100)},{p['r']}\n" for p in L['pois'])
    files[DATA / 'aurelia_roads.json'] = json.dumps([dict(id=r['id'], type=r['type'], width_m=r['w'], points=[[float(x) for x in q[:3]] + [q[3]] for q in r['points']]) for r in m['road']], separators=(',', ':')).replace('},{', '},\n{') + '\n'
    if a.check:
        bad = [str(p.relative_to(ROOT)) for p, t in files.items() if not p.exists() or p.read_text() != t]; shutil.rmtree(tmp)
        if bad: sys.exit('out of date, run Tools/world/gen_world.py: ' + ', '.join(bad))
    else:
        for p, t in files.items(): p.parent.mkdir(parents=True, exist_ok=True); p.write_text(t)
    land, walk, *_ = m['land']; print(f"{len(L['pois'])} locations, {len(B)} buildings, {land:.2f} km2 land, {walk:.1f}% walkable, {sum(r['length'] for r in m['road']) / 1000:.1f} km of road")
if __name__ == '__main__': main()
