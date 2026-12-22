# Phases 16 to 26: what exists and what does not

Written 2026-12-20. This page is the honest status of playbook steps 93 to 156. "Tested" means a test in this repository ran and passed on a Mac with no Unreal Engine. "Written" means source exists but has never been compiled or run in the engine. "Needs" lists what only people, devices or paid services can provide.

| Phase | Tested here | Written, not run in the engine | Needs |
|---|---|---|---|
| 16 Lobby and menu | Settings ranges, clamping, versioned save/load, 15 s display revert, key conflicts, contrast ratios, touch-target and text-growth maths, entry flow with no dead ends, play button states, queue watchdog, purchase flow (retry-safe key, late answers), notifications (once, offline queue), optimistic equip rollback, emote/ping/quick-chat validation and rate limits, HUD layout at 9 screen shapes (`Tools/rules_tests/p16.inc`) | `UI/UCFrontEnd` subsystem, `Match/UCQuickChat` | All widgets and art in Unreal (UMG/Common UI), fonts, icons, sound, 3D lobby scene |
| 17 Modes | Mode config validation, registry and remote switch, wipe detection and placement (solo, duo, squad), party packing, Team Battle tickets, capture, respawn, autobalance, 500 simulated 16v16 matches, practice maths (`p17.inc`); custom lobby backend (`Services/custom`) | none yet | Data assets, map for Team Battle, practice range level, real multi-client test |
| 18 Progression | XP, daily cap, levels, quests, achievements (60), battle pass (100+10 tiers), leaderboards, stats and history backend, economy simulator (`Services/test/progression.test.mjs`, `economy_sim.test.mjs`) | none | PostgreSQL persistence for these (they are in memory), Career UI, real player data |
| 19 Shop | 120-item catalogue and validator, wallet ledger, shop rotation, IAP receipt flow with fake store verifiers (`economy.test.mjs`, `chaos.test.mjs`) | locker UI logic is in `UiFlow.h` | Cosmetic art (120 items), Apple/Google/Steam developer accounts and sandbox tests, store SDK code |
| 20 Social | Friends, presence privacy, blocks, parties, text chat filter, moderation roles, reports, sanctions, appeals (`social.test.mjs`) | none | Voice provider contract and SDK ([voice_provider.md](../social/voice_provider.md)), moderation dashboard UI, real moderators |
| 21 Audio and VFX | Voice budget (64 PC, 32 mobile) and priorities, ducking, distance and occlusion, music state machine, 12 surfaces (`p21.inc`) | none | All sound assets, music, VFX assets (see [briefs](../audio_vfx/README.md)), MetaSounds/Niagara setup |
| 22 Mobile | Multi-touch router, virtual stick, camera drag limits, aim assist bounds and server cap, gyro, layout validation, input hot swap | none | Touch widgets, real phones and tablets, controllers |
| 23 Optimisation | Budget table consistency, device classification, thermal controller, frame statistics, regression checker, package size check | none | Profiling on real hardware. **No performance number in this repository was measured.** |
| 24 Security | RPC audit script (28 RPCs, about 10 real gaps found and fixed in source), exploit regression suite (backend and rules), MFA, behavioural detection, ban pipeline, privacy export/erase | none | Easy Anti-Cheat / BattlEye accounts and SDK, Play Integrity / App Attest setup, penetration test, lawyer review |
| 25 Testing | Backend suite (61 tests), rules suite (about 1.57 million checks), chaos run on the economy | none | Dedicated-server soak with real clients, device certification, playtests |
| 26 Release | Tutorial state machine, string tables and pseudo-localisation, feature flags and kill switches | none | Translations, store pages, legal text from a lawyer, build pipeline with signing keys, launch |

## Findings from this work

1. **Real bug (fixed):** the wallet accepted a grant of 2^60 coins, which made the balance unreadable, and a negative grant acted as a debit. See EX-03 in [exploit_log.md](../security/exploit_log.md).
2. **Real gaps (fixed):** the first RPC audit run listed 29 findings. About 10 of the 27 server RPCs really lacked a rate limit or an argument check (inventory select/swap/drop, emote, seat change, leave vehicle, leave airship, build pose, spectator cycle, use item); the rest were limits the scanner did not recognise. All are fixed in source (not run in the engine). See [rpc_audit.md](../security/rpc_audit.md).
3. **Design finding:** warm-white text on the ember (orange) button has contrast 2.3 to 1, below the 4.5 needed. Button labels on ember must be the dark ink colour (7.0 to 1). See [ui/README.md](../ui/README.md).
4. **Economy finding (fixed):** level coins were uncapped after prestige and paid a heavy player about 30 legendaries' worth per season; after prestige they are now a flat 25. Remaining tuning concerns are in [economy/README.md](../economy/README.md).
5. **HUD finding:** on a 4:3 screen the HUD fits only up to 1.03 times scale, on a 20:9 phone only 1.04. The settings slider is limited by `MaxHudScale` so a player cannot choose a broken layout.

## How to run everything

```bash
bash Tools/test_all.sh
```
