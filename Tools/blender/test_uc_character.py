"""blender -b --python-exit-code 1 -P Tools/blender/test_uc_character.py   Round-trips a synthetic rig through FBX."""
import pathlib, sys, tempfile
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import bpy
import uc_character as uc
tmp = pathlib.Path(tempfile.mkdtemp())
uc.template(tmp / 't.blend')
rig = uc.armatures()[0]
assert len(rig.data.bones) == len(uc.SPEC['bones'])
assert abs(max(b.tail_local.z for b in rig.data.bones) - 1.8) < 1e-4, 'rig must be 180 cm'

def blob(lod, rings):   # test geometry only, never exported into the project
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=rings, radius=.1, location=(0, 0, 0))
    o = bpy.context.object; o.name = f'Test_LOD{lod}'
    g = o.vertex_groups.new(name='head'); g.add(range(len(o.data.vertices)), 1, 'REPLACE')
    o.modifiers.new('rig', 'ARMATURE').object = rig; o.parent = rig
    return o
a, b = blob(0, 16), blob(1, 8)
assert uc.validate() == [], uc.validate()
def fails(text): assert any(text in e for e in uc.validate()), (text, uc.validate())
a.scale.x = 2; fails('apply rotation'); a.scale.x = 1
a.vertex_groups['head'].name = 'Head'; fails('no bone: Head'); a.vertex_groups['Head'].name = 'head'
a.vertex_groups['head'].add([0], .5, 'REPLACE'); fails('do not add up'); a.vertex_groups['head'].add([0], 1, 'REPLACE')
extra = [a.vertex_groups.new(name=n) for n in ('neck_01', 'neck_02', 'spine_01', 'spine_02', 'spine_03', 'spine_04', 'spine_05', 'pelvis')]
for g in extra: g.add([0], .1, 'REPLACE')
a.vertex_groups['head'].add([0], .2, 'REPLACE'); fails('exceed 8')
for g in extra: a.vertex_groups.remove(g)
a.vertex_groups['head'].add([0], 1, 'REPLACE')
rig.data.bones['hand_l'].name = 'Hand.L'; fails('missing bone hand_l'); fails('unknown bone Hand.L'); rig.data.bones['Hand.L'].name = 'hand_l'
b.name = 'Test_LOD2'; fails('without gaps'); b.name = 'Test_LOD1'
keep = uc.SPEC['lodTriangles']['pc'][0]; uc.SPEC['lodTriangles']['pc'][0] = 10; fails('over the pc budget'); uc.SPEC['lodTriangles']['pc'][0] = keep
assert uc.export('UC_Body_Test', tmp / 'fbx') == []
names = sorted(p.name for p in (tmp / 'fbx').iterdir())
assert names == ['SK_UC_Body_Test_LOD0.fbx', 'SK_UC_Body_Test_LOD1.fbx'], names
uc.import_fbx(tmp / 'fbx' / names[0], tmp / 'back.blend')
rig = uc.armatures()[0]
assert {x.name for x in rig.data.bones} == {x['name'] for x in uc.SPEC['bones']}, 'bone names changed in the round trip'
top = max((rig.matrix_world @ x.head_local).z for x in rig.data.bones)
assert abs(top - 1.56) < .01, f'scale or axis changed: head bone at {top} m, expected 1.56'
left = (rig.matrix_world @ rig.data.bones['hand_l'].head_local).x
assert left > .5, 'left and right swapped'
assert uc.validate() == [], uc.validate()
print('blender pipeline test passed')
