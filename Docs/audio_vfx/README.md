# Audio and VFX: rules and briefs

Status: rules tested (`Tools/rules_tests/p21.inc`). **No sound or effect asset exists.** All of it needs sound designers, a composer and VFX artists, and must be original.

## Mix rules (tested)

* Voice budget 64 on PC and 32 on phones. When full, the lowest priority loses; the player's own weapon and UI never lose a voice to ambience or footsteps.
* Priorities: UI 100, own weapon 90, voice 85, explosion 70, enemy weapon 60, impact 50, footstep 40, music 35, ambience 10.
* Distance falls off to zero at the outer radius; each wall cuts 6 dB and darkens the sound; more than four walls and the sound is silent.
* Ducking: music and ambience fall 8 dB when a high-priority sound plays (attack 50 ms, release 400 ms).
* Footstep range: crouch 6 m, walk 17 m, sprint 28 m, scaled per surface (metal and gravel louder, snow and mud quieter). Sound is a game mechanic, so these are balance values.
* Music states: lobby, drop, explore, tension, combat, storm, final circle, victory, defeat; a change needs the new state to hold 2.5 s and the old one to have lasted 8 s, except victory and defeat.

## Asset briefs

Weapons: for each weapon class in the weapon table, a close shot (3 layers: transient, body, tail), a distant shot, a reload set, an empty click, a pickup and a drop sound. Footsteps: 12 surfaces x walk, sprint, crouch, land, slide. Ambience: coast, forest, town, interior, wind and storm loops. Music: 9 states, each in stems that can switch on bar lines. UI: 40 short sounds (click, hover, confirm, error, purchase, level up, notification). Loudness target: match in -16 LUFS integrated, UI peaks under -6 dBFS (`RmsDb` in the rules is only a CI sanity check, real LUFS needs an audio tool).

VFX: muzzle flash per weapon class, tracer, impact on 12 surfaces, explosion small/large, smoke, building piece hit and break, harvest chips, heal, shield, revive, storm wall and storm inside, airship wind, glider trail, level-up. Budgets per device tier are in [perf/budgets.md](../perf/budgets.md): effects use at most the particle count of the tier.
