# Status by phase

**Tested** = ran and passed on the development Mac. **Written** = exists, never compiled or run. **Missing** = not made.

| Phase | Tested | Written | Missing |
|---|---|---|---|
| 01-02 Foundation, project setup | Docs checks, telemetry privacy, command checks, server entrypoint | Engine, server and platform packaging, CI, developer commands, F1 overlay | A first compile, a CI run, signing accounts |
| 03 Controller | Speed, slide, fall, input layout, rebinding rules; a 150 ms simulation of the shared rules | Movement, context stack, rebinding, gamepad | The same latency test in Unreal |
| 04 Characters | Blender pipeline, animation rules, ragdoll limit, face data on client and backend | Animation class, actions, hit reactions, ragdolls, creator screen, outfit layers | Models, about 250 clips, Animation Blueprint, textures |
| 05 Camera, traversal | Camera aim point, sway, aim slowdown, freefall, glide, water, ladder and spectator rules | Scopes, crosshair and hit marker, mantle, ladders, swimming, spectator views, kill camera | Animations, effects, sounds |
| 06 Terrain | Whole-island generator up to 8129 with 10 masks, 14 locations, roads, sky, map and plant rules | Sky and weather, map screen, plants, greybox island from the same data | Landscape import, ground and water materials, road and plant meshes, GPU measurements |
| 07 Buildings | Rooms, stairs and loot places of 73 building types, tunnels, vehicle and interaction rules, art limits | Doors, lifts, glass, safes, lockers, machines, secret vault, 4 vehicles | Building kit, 240 props, vehicle models, zip lines (optional) |
| 08 Weapons | Numbers and balance of 40 guns, firing, recoil, spread, reload, rewound hitboxes, explosions, close combat | Weapon component, thrown items, rockets, smoke, hit marker, shooting range, effects | Models, clips, sounds, effects; turret and melee block (optional); pickup telemetry |
| 09 Inventory, loot | Item registry, hash check, CSV import, inventory with a 10,000-operation random test, pickup arbitration (30 players, 10 items), 1,000 simulated loot matches | Item assets, registry subsystem, loot subsystem, inventory component | Fast-array replication, inventory screen, item art |
| 10 Health, damage | 30+ damage cases, consumables, downed and revive, assists, kill feed | Attribute set, damage execution, downed component | Ability system wiring on the player state, feedback screens |
| 11 Harvesting | Yield, weak spots, tool rules, foliage snapshot size | Harvestable component, foliage subsystem | Removal message to clients, effects, art |
| 12 Building | 206 snapping cases, support, collapse, 512 edit masks, 100,000-operation random test | Packed build authority | Migration of the old piece component, piece art, hologram |
| 13 Match | State machine, zone planning (1,000 matches), airship, events, signed results, reconnect tokens | Match services, result uploader with disk spill | Storm wall visual, replay, a real match |
| 14 Networking | Relevancy grid, quantisation, remote smoothing model, input replay, metrics text | Replication graph, metrics endpoint | State-hash RPC, debug overlay, Replication Graph or Iris measurement, 100-bot load test |
| 15 Matchmaking, servers | Services: argon2id login, token rotation and theft tests, lockout, matchmaking, allocator (fake), join tickets (also checked in C++), signed results, gateway over HTTP, simulation | Agones client, PostgreSQL schema, compose, Dockerfiles, Agones fleet, Terraform, Prometheus, Loki, Grafana, k6, backup scripts | A real cluster, PostgreSQL adapter, OAuth provider keys, email delivery, keychain storage, mTLS, a load test run |
| 16 Lobby, menu | Settings ranges and revert, entry flow, play button, purchase flow, notifications, equips, comms, HUD layout at 9 screen shapes, contrast | Front-end subsystem, quick chat | All widgets and art; see [phases 16 to 26](phase16_26/README.md) |
| 17 Modes | Mode configs, wipe and placement, party packing, Team Battle (500 simulated matches), practice maths, custom lobbies (backend) | none | Data assets, Team Battle map, practice level, multi-client test |
| 18 Progression | XP, quests, 60 achievements, battle pass, leaderboards, stats backend, economy simulator | none | Persistence in PostgreSQL, Career UI, real player data |
| 19 Shop | 120-item catalogue, wallet ledger, rotation, IAP flow with fake stores, chaos run | none | Cosmetic art, store accounts and sandbox tests, SDK code |
| 20 Social | Friends, presence, parties, chat filter, reports, sanctions, appeals | none | Voice provider and SDK, moderation dashboard UI |
| 21 Sound, VFX | Voice budget, ducking, occlusion, music states, surfaces | Cue table | All audio and effects |
| 22 Mobile | Touch router, stick, aim assist and server cap, gyro, layout validation, hot swap | Touch controls in HUD | Widgets, layout editor UI, device testing |
| 23 Optimisation | Budget table, device tiers, thermal controller, regression gate | Scalability and device profiles | **All measurements** on real hardware |
| 24 Security | RPC audit (28 RPCs), exploit suite, MFA, detection, bans, privacy export/erase, rate limits | Same checks in RPCs | Easy Anti-Cheat or BattlEye, Play Integrity, external penetration test |
| 25 Testing | 1.57 million rule checks, 61 backend tests, chaos run | Labelled test bots | Soak and load on real infra, play tests, device certification |
| 26 Release | Tutorial state machine, string checks, flags | Checklist, containers, CI | Translations, store accounts, legal text, signing, launch |

## Known gaps in written code
- Players who leave early are missing from match results, so they earn nothing for that match.
- Phases 16 to 26: see [what is tested, written and missing](phase16_26/README.md).
- Phases 09 to 15: see [what is tested, written and missing](phase09_15/README.md).
- Matchmaking, parties and tickets live in memory: one backend process only, and a restart clears them. Accounts and wallet are kept in SQLite; move to PostgreSQL before running several copies.
- `GS->PlayersAlive`, names and scores are visible to every client by design; inventories are owner-only.
- `purchase` and `settings_change` statistics are defined but nothing sends them: the shop and settings screens do not exist.
- Crouching changes the hit capsule at once; only the view and the greybox body blend over 0.15 s.
- Hitboxes follow stance (head, chest, hips, arms, legs), not the animated skeleton.
- At 200 ms round trip only 41% of shots aimed straight at a running target hit; up to 150 ms all do. See [Phase 08](phase08/README.md).
- Touch players cannot drive yet: they can ride as passengers.
- Debug lines stand in for tracers until `DA_WeaponLooks` has one, and for the build preview; they do not draw in Shipping builds.
- The greybox is flat: same places and buildings, no hills, one small lake. Import the heightmap by hand ([terrain](phase06/terrain.md)).
- Scattered greybox shapes are stand-ins and must not ship.
