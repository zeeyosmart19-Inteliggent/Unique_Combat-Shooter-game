"""Run inside the Unreal Editor (Python Editor Script Plugin). NOT yet run: no Unreal on the authoring machine.

  py Tools/unreal/import_character.py "/abs/path/SK_UC_Body_Neutral_LOD0.fbx"

Imports LOD0 onto the shared skeleton with the project's settings, then adds LOD1..n found next to it.
"""
import pathlib
import sys
import unreal

DEST = '/Game/UC/Character/Bodies'
SKELETON = '/Game/UC/Character/SK_UC_Mannequin'


def options(skeleton):
    o = unreal.FbxImportUI()
    o.import_mesh, o.import_as_skeletal, o.import_animations = True, True, False
    o.import_materials = o.import_textures = False          # materials are project instances, never auto-made
    o.create_physics_asset = False                          # PA_UC_Mannequin is shared by every body
    o.mesh_type_to_import = unreal.FBXImportType.FBXIT_SKELETAL_MESH
    if skeleton: o.skeleton = skeleton
    s = o.skeletal_mesh_import_data
    s.import_morph_targets = True
    s.use_t0_as_ref_pose = False
    s.preserve_smoothing_groups = True
    s.normal_import_method = unreal.FBXNormalImportMethod.FBXNIM_IMPORT_NORMALS_AND_TANGENTS
    s.convert_scene, s.force_front_x_axis, s.import_uniform_scale = True, False, 1.0
    return o


def run(path):
    path = pathlib.Path(path)
    if not path.stem.endswith('_LOD0'): raise SystemExit('pass the _LOD0 file')
    name = path.stem[:-5]
    skeleton = unreal.load_asset(SKELETON) if unreal.EditorAssetLibrary.does_asset_exist(SKELETON) else None
    task = unreal.AssetImportTask()
    task.filename, task.destination_path, task.destination_name = str(path), DEST, name
    task.automated = task.replace_existing = True
    task.save = True
    task.options = options(skeleton)
    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
    mesh = unreal.load_asset(f'{DEST}/{name}')
    if not mesh: raise SystemExit('import failed, see the Output Log')
    sub = unreal.get_editor_subsystem(unreal.SkeletalMeshEditorSubsystem)
    for lod in range(1, 8):
        f = path.with_name(f'{name}_LOD{lod}.fbx')
        if not f.exists(): break
        if sub.import_lod(mesh, lod, str(f)) < 0: unreal.log_error(f'LOD{lod} failed')
    unreal.EditorAssetLibrary.save_loaded_asset(mesh)
    unreal.log(f'imported {name}')


if __name__ == '__main__':
    run(sys.argv[1])
