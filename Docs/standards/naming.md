# Naming
C++ prefixes: A (Actor), U (UObject), F (struct), E (enum), I (interface), T (template). Project prefix UC, e.g. AUCCharacter, UUCInventoryComponent.
Asset prefixes: SK_ skeletal mesh, SM_ static mesh, M_ material, MI_ material instance, T_ texture, BP_ blueprint, WBP_ widget, ABP_ anim BP, AM_ montage, NS_ Niagara, DA_ data asset, DT_ data table, L_ level, MS_ MetaSound, SC_ sound cue/class, PA_ physics asset, SSP_ subsurface profile, IA_ input action, IMC_ input mapping context, AS_ animation sequence, BS_ blend space, AO_ aim offset, AL_ linked anim layer, PSD_ pose search database, PSS_ pose search schema, CR_ control rig, MPC_ material parameter collection, MF_ material function, RT_ render target, C_ curve, LS_ level sequence.
Folders: /Content/UC/<Module>/<Type>/. Backend: snake_case SQL, camelCase JSON, kebab-case service names.
`Tools/check_assets.py` reads the prefix list from this file, so add a prefix here before using it. `.umap` files must start with `L_`.
