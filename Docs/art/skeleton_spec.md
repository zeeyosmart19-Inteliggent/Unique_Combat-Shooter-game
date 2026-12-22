# UNIQUE COMBAT - Skeleton Spec (Phase 04)
One shared skeleton `SK_UC_Mannequin` for all bodies. UE-mannequin-compatible spine/limb names are used so retargeting and marketplace animation work.
Root, pelvis, spine_01-05, neck_01-02, head, clavicle_l/r, upperarm_l/r (+twist), lowerarm_l/r (+twist), hand_l/r + fingers, thigh_l/r (+twist), calf_l/r (+twist), foot_l/r, ball_l/r, plus IK bones ik_foot_root, ik_foot_l/r, ik_hand_root, ik_hand_gun, ik_hand_l/r.
Sockets: hand_r_weapon, hand_l_grip, back_weapon, back_pack, head_cosmetic, glider_root, harvest_tool, hip_l, hip_r.
Face morph layout (FUCCharacterAppearance.FaceMorphs, byte 0-255 -> -1..1), index: 0 jaw_width, 1 jaw_length, 2 chin_height, 3 cheek_fullness, 4 nose_width, 5 nose_length, 6 nose_bridge, 7 eye_size, 8 eye_spacing, 9 eye_tilt, 10 brow_height, 11 brow_angle, 12 lip_fullness, 13 mouth_width, 14 ear_size, 15 ear_angle, 16 chin_width, 17 cheekbone_height, 18 brow_thickness, 19 lip_upper, 20 lip_lower, 21 eye_depth, 22 nose_tip, 23 jaw_angle.
Morph target names are these names for positive values and the same name plus `_neg` for negative values. New sliders are only ever added at the end, so saved faces stay valid.
Machine-readable copy with parents and positions: `Content-Data/character/skeleton.json` (used by the Blender tools). Change both together.
Physics asset hitboxes: head, neck, chest, abdomen, pelvis, upperarm_l/r, lowerarm_l/r, thigh_l/r, calf_l/r, foot_l/r (planned for per-bone lag compensation; hit tests use the capsule today).
