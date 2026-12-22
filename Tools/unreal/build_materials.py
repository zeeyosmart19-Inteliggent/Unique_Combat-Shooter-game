"""Run inside the Unreal Editor (Python Editor Script Plugin). NOT yet run: no Unreal on the authoring machine.

  py Tools/unreal/build_materials.py

Makes MPC_UC, the six master materials with their parameters, and a plain water material for the greybox lake.
Existing assets are left alone, so artists' changes are never overwritten: delete an asset to have it made again.
The masters are a correct starting point (colour, normal, roughness, metal, wetness). The special effects listed in
Docs/art/materials.md are wired by a technical artist; the parameters for them are made here, unconnected.
The landscape material is NOT made here: Docs/phase06/landscape_material.md describes it.
"""
import pathlib
import sys
import unreal
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / 'art'))
from art_data import COLLECTION, MASTERS

CORE, ART = '/Game/UC/Core', '/Game/UC/Art/Materials'
M, P = unreal.MaterialEditingLibrary, unreal.MaterialProperty
BLANK = {'t': '/Engine/EngineResources/WhiteSquareTexture', 'm': '/Engine/EngineResources/WhiteSquareTexture', 'n': '/Engine/EngineMaterials/DefaultNormal'}


def make(name, folder, cls, factory):
    path = f'{folder}/{name}'
    if unreal.EditorAssetLibrary.does_asset_exist(path): unreal.log(f'kept {path}'); return unreal.load_asset(path), False
    return unreal.AssetToolsHelpers.get_asset_tools().create_asset(name, folder, cls, factory), True


def collection():
    c, new = make('MPC_UC', CORE, unreal.MaterialParameterCollection, unreal.MaterialParameterCollectionFactoryNew())
    if not new: return c
    def entry(cls, name, value): e = cls(); e.set_editor_property('parameter_name', name); e.set_editor_property('default_value', value); return e
    c.set_editor_property('scalar_parameters', [entry(unreal.CollectionScalarParameter, n, v) for n, v in COLLECTION['scalars'].items()])
    c.set_editor_property('vector_parameters', [entry(unreal.CollectionVectorParameter, n, unreal.LinearColor(*v, 1)) for n, v in COLLECTION['vectors'].items()])
    unreal.EditorAssetLibrary.save_loaded_asset(c); return c


def node(mat, cls, x, y, **props):
    e = M.create_material_expression(mat, cls, x, y)
    for k, v in props.items(): e.set_editor_property(k, v)
    return e


def parameter(mat, name, kind, default, y):
    if kind in BLANK:
        sampler = {'t': unreal.MaterialSamplerType.SAMPLERTYPE_COLOR, 'n': unreal.MaterialSamplerType.SAMPLERTYPE_NORMAL, 'm': unreal.MaterialSamplerType.SAMPLERTYPE_COLOR}[kind]   # change masks to Linear Color once real textures are in
        return node(mat, unreal.MaterialExpressionTextureSampleParameter2D, -900, y, parameter_name=name, texture=unreal.load_asset(BLANK[kind]), sampler_type=sampler)
    if kind == 's': return node(mat, unreal.MaterialExpressionScalarParameter, -900, y, parameter_name=name, default_value=float(default))
    if kind == 'v': return node(mat, unreal.MaterialExpressionVectorParameter, -900, y, parameter_name=name, default_value=unreal.LinearColor(*default, 1))
    return node(mat, unreal.MaterialExpressionStaticSwitchParameter, -900, y, parameter_name=name, default_value=bool(default))


def times(mat, a, b, x, y, pin_a='', pin_b=''):
    n = node(mat, unreal.MaterialExpressionMultiply, x, y); M.connect_material_expressions(a, pin_a, n, 'A'); M.connect_material_expressions(b, pin_b, n, 'B'); return n


def master(name, params, shared):
    mat, new = make(name, ART, unreal.Material, unreal.MaterialFactoryNew())
    if not new: return
    p = {n: parameter(mat, n, k, d, i * 220) for i, (n, k, d, _) in enumerate(params)}
    if name == 'M_Glass_Master':
        mat.set_editor_property('blend_mode', unreal.BlendMode.BLEND_TRANSLUCENT); mat.set_editor_property('translucency_lighting_mode', unreal.TranslucencyLightingMode.TLM_SURFACE)
        M.connect_material_property(p['Tint'], '', P.MP_BASE_COLOR); M.connect_material_property(p['Opacity'], '', P.MP_OPACITY); M.connect_material_property(p['Roughness'], '', P.MP_ROUGHNESS)
    else:
        color, rough = times(mat, p['BaseColor'], p['Tint'], -500, 0, 'RGB'), times(mat, p['ORM'], p['RoughnessScale'], -500, 440, 'G')
        if 'WetResponse' in p:   # wet: 35 % darker, 60 % smoother
            wet = times(mat, node(mat, unreal.MaterialExpressionCollectionParameter, -900, -300, collection=shared, parameter_name='Wetness'), p['WetResponse'], -650, -300)
            def soften(x, amount, y): l = node(mat, unreal.MaterialExpressionLinearInterpolate, -200, y, const_a=1.0, const_b=1.0 - amount); M.connect_material_expressions(wet, '', l, 'Alpha'); return times(mat, x, l, 0, y)
            color, rough = soften(color, .35, 0), soften(rough, .6, 440)
        M.connect_material_property(color, '', P.MP_BASE_COLOR); M.connect_material_property(rough, '', P.MP_ROUGHNESS)
        M.connect_material_property(p['Normal'], 'RGB', P.MP_NORMAL); M.connect_material_property(p['ORM'], 'R', P.MP_AMBIENT_OCCLUSION)
        if name in ('M_Metal_Master', 'M_Weapon_Master'): M.connect_material_property(p['ORM'], 'B', P.MP_METALLIC)
        if name == 'M_Weapon_Master': M.connect_material_property(times(mat, times(mat, p['RarityColor'], p['RarityPulse'], -500, 900), p['Masks'], -200, 900, '', 'R'), '', P.MP_EMISSIVE_COLOR); mat.set_editor_property('used_with_skeletal_mesh', True)
        else: mat.set_editor_property('used_with_instanced_static_meshes', True)
        if name != 'M_Weapon_Master': mat.set_editor_property('used_with_nanite', True)
    M.recompile_material(mat); unreal.EditorAssetLibrary.save_loaded_asset(mat)


def greybox_water():
    mat, new = make('M_Water_Greybox', CORE, unreal.Material, unreal.MaterialFactoryNew())
    if not new: return
    mat.set_editor_property('blend_mode', unreal.BlendMode.BLEND_TRANSLUCENT); mat.set_editor_property('two_sided', True)
    M.connect_material_property(node(mat, unreal.MaterialExpressionConstant3Vector, -400, 0, constant=unreal.LinearColor(.02, .16, .2, 1)), '', P.MP_BASE_COLOR)
    for value, prop, y in ((.65, P.MP_OPACITY, 200), (.1, P.MP_ROUGHNESS, 300)): M.connect_material_property(node(mat, unreal.MaterialExpressionConstant, -400, y, r=value), '', prop)
    M.recompile_material(mat); unreal.EditorAssetLibrary.save_loaded_asset(mat)


if __name__ == '__main__':
    shared = collection()
    for name, (_, params) in MASTERS.items(): master(name, params, shared)
    greybox_water(); unreal.log('materials are ready')
