"""UNIQUE COMBAT character tools for Blender (4.2 or newer).

  blender -b                 -P Tools/blender/uc_character.py -- template OUT.blend
  blender -b character.blend -P Tools/blender/uc_character.py -- validate [--mobile]
  blender -b character.blend -P Tools/blender/uc_character.py -- export UC_Body_Neutral OUT_DIR [--mobile]
  blender -b                 -P Tools/blender/uc_character.py -- import IN.fbx OUT.blend

The scene holds one armature plus meshes named <anything>_LOD0, _LOD1 ... Several meshes may share a LOD.
Exits with code 1 when validation fails; export refuses to write an invalid character.
"""
import json, pathlib, re, sys
import bpy
from mathutils import Vector

ROOT = pathlib.Path(__file__).resolve().parents[2]
SPEC = json.loads((ROOT / 'Content-Data/character/skeleton.json').read_text())
LOD = re.compile(r'_LOD(\d)$')


def armatures():
    return [o for o in bpy.context.scene.objects if o.type == 'ARMATURE']


def meshes():
    return [o for o in bpy.context.scene.objects if o.type == 'MESH']


def validate(mobile=False):
    err, plat = [], 'mobile' if mobile else 'pc'
    rigs = armatures()
    if len(rigs) != 1:
        return [f'expected exactly 1 armature, found {len(rigs)}']
    rig = rigs[0]
    want = {b['name']: b['parent'] for b in SPEC['bones']}
    have = {b.name: b.parent.name if b.parent else None for b in rig.data.bones}
    err += [f'missing bone {n}' for n in want if n not in have]
    err += [f'unknown bone {n} (fix the name or add it to skeleton.json)' for n in have if n not in want]
    err += [f'bone {n}: parent is {have[n]}, expected {p}' for n, p in want.items() if n in have and have[n] != p]
    unit = bpy.context.scene.unit_settings.scale_length
    if abs(unit - 1) > 1e-6 and abs(unit - .01) > 1e-6:
        err.append(f'scene unit scale is {unit}; use metres (1.0) or centimetres (0.01)')
    tris, limit = {}, SPEC['maxInfluences'][plat]
    for o in meshes():
        m = LOD.search(o.name)
        if not m:
            err.append(f'{o.name}: name must end in _LOD0, _LOD1 ...'); continue
        if any(abs(s - 1) > 1e-4 for s in o.scale) or any(abs(r) > 1e-4 for r in o.rotation_euler):
            err.append(f'{o.name}: apply rotation and scale')
        me = o.data
        me.calc_loop_triangles()
        tris[int(m[1])] = tris.get(int(m[1]), 0) + len(me.loop_triangles)
        if not me.uv_layers:
            err.append(f'{o.name}: no UV map')
        if not any(x.type == 'ARMATURE' and x.object == rig for x in o.modifiers):
            err.append(f'{o.name}: no Armature modifier pointing at {rig.name}')
        bad = [g.name for g in o.vertex_groups if g.name not in want]
        if bad:
            err.append(f'{o.name}: vertex groups with no bone: {", ".join(bad[:5])}')
        none = over = total = 0
        for v in me.vertices:
            w = [g.weight for g in v.groups if g.weight > 1e-4]
            none += not w
            over += len(w) > limit
            total += bool(w) and abs(sum(w) - 1) > .01
        if none: err.append(f'{o.name}: {none} vertices have no weight')
        if over: err.append(f'{o.name}: {over} vertices exceed {limit} influences')
        if total: err.append(f'{o.name}: {total} vertices have weights that do not add up to 1')
    if not tris:
        err.append('no meshes')
    elif sorted(tris) != list(range(len(tris))):
        err.append(f'LODs must run 0..n without gaps, found {sorted(tris)}')
    budget = SPEC['lodTriangles'][plat]
    for lod, n in sorted(tris.items()):
        print(f'LOD{lod}: {n} triangles')
        if lod >= len(budget): err.append(f'LOD{lod} is beyond the {len(budget)} {plat} LODs')
        elif n > budget[lod]: err.append(f'LOD{lod}: {n} triangles is over the {plat} budget of {budget[lod]}')
    return err


def export(name, out, mobile=False):
    if not re.fullmatch(r'UC_[A-Z][A-Za-z0-9]*(_[A-Z][A-Za-z0-9]*)*', name):
        sys.exit(f'bad name {name!r}; use for example UC_Body_Neutral')
    err = validate(mobile)
    if err:
        return err
    out = pathlib.Path(out); out.mkdir(parents=True, exist_ok=True)
    rig = armatures()[0]
    rig.name = 'Armature'   # Unreal drops an object with this exact name; any other name becomes an extra root bone
    for lod in sorted({int(LOD.search(o.name)[1]) for o in meshes()}):
        bpy.ops.object.select_all(action='DESELECT')
        rig.hide_set(False); rig.select_set(True)
        for i, o in enumerate(x for x in meshes() if LOD.search(x.name)[1] == str(lod)):
            o.hide_set(False); o.select_set(True)
        bpy.context.view_layer.objects.active = rig
        path = out / f'SK_{name}{"_Mobile" if mobile else ""}_LOD{lod}.fbx'
        bpy.ops.export_scene.fbx(
            filepath=str(path), use_selection=True, object_types={'ARMATURE', 'MESH'},
            axis_forward='-Z', axis_up='Y', global_scale=1.0, apply_unit_scale=True, apply_scale_options='FBX_SCALE_NONE',
            use_mesh_modifiers=True, mesh_smooth_type='FACE', use_tspace=True,
            add_leaf_bones=False, primary_bone_axis='Y', secondary_bone_axis='X', use_armature_deform_only=False, bake_anim=False)
        print('wrote', path.name)
    return []


def template(path):
    """Clean rig with the bone names and proportions from skeleton.json. Contains no body: artists model that."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    data = bpy.data.armatures.new('SK_UC_Mannequin')
    rig = bpy.data.objects.new('Armature', data)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    for b in SPEC['bones']:
        e = data.edit_bones.new(b['name'])
        e.head, e.tail = Vector(b['head']) / 100, Vector(b['tail']) / 100
        if b['parent']: e.parent = data.edit_bones[b['parent']]
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.wm.save_as_mainfile(filepath=str(pathlib.Path(path).resolve()))


def import_fbx(src, dst):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=str(pathlib.Path(src).resolve()), automatic_bone_orientation=False, ignore_leaf_bones=False)
    bpy.ops.wm.save_as_mainfile(filepath=str(pathlib.Path(dst).resolve()))


def main(argv):
    mobile = '--mobile' in argv
    a = [x for x in argv if x != '--mobile']
    if a[:1] == ['template'] and len(a) == 2: template(a[1]); err = []
    elif a == ['validate']: err = validate(mobile)
    elif a[:1] == ['export'] and len(a) == 3: err = export(a[1], a[2], mobile)
    elif a[:1] == ['import'] and len(a) == 3: import_fbx(a[1], a[2]); err = []
    else: sys.exit(__doc__)
    for e in err: print('ERROR', e)
    print(f'{len(err)} problems')
    sys.exit(bool(err))


if __name__ == '__main__' and '--' in sys.argv:
    main(sys.argv[sys.argv.index('--') + 1:])
