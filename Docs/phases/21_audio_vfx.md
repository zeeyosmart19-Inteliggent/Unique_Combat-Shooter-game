# Phase 21: sound and effects

Create one `UCFeedbackSet` asset at `/Game/UC/Audio/DA_Feedback` and fill these cues. All sounds must be original or properly licensed.

The game already calls every cue below. A cue without a sound or effect is silent and does no harm. Each weapon can have its own sounds in `DA_WeaponLooks` ([weapon art](../art/weapon_art_spec.md)).

| Group | Cues |
|---|---|
| Weapons | `Weapon_Fire` `Weapon_Empty` `Weapon_Reload` `Weapon_Equip` `Impact_World` `Impact_Body` `Melee_Swing` |
| Hit confirmation, own ears only | `Hit_Body` `Hit_Head` `Hit_ShieldBreak` `Hit_Elimination` |
| Thrown items | `Throw_Release` `Throw_Bounce` `Mine_Arm` `Trap_Snap` `Smoke_Cloud` |
| Explosions | `Explosion_Frag` `Explosion_Impulse` `Explosion_Flash` `Explosion_Mine` `Explosion_Charge` `Explosion_Rocket` `Explosion_Barrel` `Explosion_Vehicle` |
| Steps and landing | `Step_<surface>` `Step_Wet` `Step_Water` `Land_Soft` `Land_Hard` `Land_Heavy` `Ladder_Grab` `Ladder_Step` |
| Air and water | `Wind_Loop` `Glider_Open` `Glider_Close` `Water_Splash` `Water_Ripple` `Water_Bubbles` `Water_Under` `Water_Surface` |
| Buildings | `Door_Open` `Door_Close` `Door_Break` `Glass_Break` `Crate_Break` `Vault_Open` |
| Vehicles | `Engine_Loop` `Vehicle_Dust` `Vehicle_Smoke` `Vehicle_Wake` |
| Nature | `Rain_Loop` `Thunder` `Tree_Fall` `Rock_Break` |
| Map | `UI_Ping` `UI_Ping_Danger` |

Still without a call: placing and destroying building pieces, healing, the storm warning and the victory sound.

Mix priorities: enemy footsteps and shots above everything else. Every important sound also needs a visual indicator for deaf and hard-of-hearing players. Effects must not hide players or flash more than three times per second.
