"""Run inside the Unreal Editor (Python Editor Script Plugin). NOT yet run: no Unreal on the authoring machine.

  py Tools/unreal/validate_art.py            checks /Game/UC/Art/Kit and /Game/UC/Combat/Meshes
  py Tools/unreal/validate_art.py --import "/abs/folder"   imports every SM_*.fbx there into the kit first

The limits are in Tools/art/mesh_rules.py and are tested without Unreal.
"""
import pathlib
import sys
import unreal
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / 'art'))
import mesh_rules

KIT, WEAPONS = '/Game/UC/Art/Kit', '/Game/UC/Combat/Meshes'


def bring_in(folder):
    tasks = []
    for f in sorted(pathlib.Path(folder).glob('SM_*.fbx')):
        o = unreal.FbxImportUI(); o.import_mesh, o.import_as_skeletal, o.import_materials, o.import_textures = True, False, False, False; o.mesh_type_to_import = unreal.FBXImportType.FBXIT_STATIC_MESH
        s = o.static_mesh_import_data; s.combine_meshes, s.generate_lightmap_u_vs, s.auto_generate_collision, s.convert_scene = True, True, False, True   # collision comes from UCX_ shapes in the file
        t = unreal.AssetImportTask(); t.filename, t.destination_path, t.automated, t.replace_existing, t.save, t.options = str(f), KIT, True, True, True, o; tasks.append(t)
    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks(tasks); unreal.log(f'{len(tasks)} files imported')


def largest_texture(materials):
    size = 0
    for m in materials:
        if m: size = max([size] + [max(t.blueprint_get_size_x(), t.blueprint_get_size_y()) for t in unreal.MaterialEditingLibrary.get_used_textures(m) if isinstance(t, unreal.Texture2D)] if hasattr(unreal.MaterialEditingLibrary, 'get_used_textures') else [size])
    return size


def kit_facts(m):
    sub = unreal.get_editor_subsystem(unreal.StaticMeshEditorSubsystem); b = m.get_bounding_box()
    return dict(name=m.get_name(), size=tuple(getattr(b.max, a) - getattr(b.min, a) for a in 'xyz'), low=(b.min.x, b.min.y, b.min.z), tris=m.get_num_triangles(0), materials=len(m.static_materials),
                collision=sub.get_simple_collision_count(m) + sub.get_convex_collision_count(m), nanite=m.get_editor_property('nanite_settings').enabled)


def weapon_facts(m):
    sub = unreal.get_editor_subsystem(unreal.SkeletalMeshEditorSubsystem); e = m.get_bounds().box_extent; lods = sub.get_lod_count(m)
    return dict(name=m.get_name(), tris=[sub.get_num_triangles(m, i) if hasattr(sub, 'get_num_triangles') else sub.get_num_verts(m, i) for i in range(lods)], sockets=[str(m.get_socket_by_index(i).socket_name) for i in range(m.num_sockets())],
                materials=len(m.materials), texture=largest_texture([x.material_interface for x in m.materials]), length=2 * max(e.x, e.y, e.z), close=int((m.get_name().split('_') + ['0', '0', '0'])[2] or 0) >= 70)


def run():
    total = checked = 0
    for folder, cls, facts, rules in ((KIT, unreal.StaticMesh, kit_facts, mesh_rules.kit), (WEAPONS, unreal.SkeletalMesh, weapon_facts, mesh_rules.weapon)):
        for path in unreal.EditorAssetLibrary.list_assets(folder, recursive=True) if unreal.EditorAssetLibrary.does_directory_exist(folder) else []:
            a = unreal.load_asset(path)
            if not isinstance(a, cls): continue
            checked += 1
            for p in rules(facts(a)): total += 1; unreal.log_error(f'{a.get_name()}: {p}')
    unreal.log(f'{checked} meshes checked, {total} problems')
    if total: raise SystemExit(1)


if __name__ == '__main__':
    if '--import' in sys.argv: bring_in(sys.argv[sys.argv.index('--import') + 1])
    run()
