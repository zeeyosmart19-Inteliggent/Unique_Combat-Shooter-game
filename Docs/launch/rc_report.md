# Release candidate report

**Verdict: NOT a release candidate. The game has never been built, run, or played.** This page is the sign-off checklist filled in with what is true today. Date: 2026-12-20.

| Gate | Result |
|---|---|
| Unreal project compiles (client, server, all platforms) | **Not checked.** No Unreal Engine on the machine that wrote the code. A cheap structure check passes but is not a compile. |
| Rules tests (about 1.57 million checks, sanitisers) | Pass (see the last run below) |
| Backend tests (Services and Backend) | Pass (see below) |
| RPC audit | 0 findings on 28 RPCs, after fixing about 10 real gaps in source. Not tested in the engine. |
| Localisation check | Pass for English. No translation exists. |
| Multi-client test with a dedicated server | **Not done** |
| Engine version | 5.5 chosen ([ADR-0003](../decisions/ADR-0003-engine-version.md)); not installed, commit not pinned |
| Proven server capacity | **None.** No player count has been tested; see the capacity gate in the [PRD](../product/PRD.md) |
| Tested platforms | None for the Unreal game. The browser prototype is a separate offline demo |
| Asset licence register | No external assets recorded ([register](../legal/licences/README.md)) |
| Soak, load, chaos on real infrastructure | **Not done.** Only an in-process chaos run on the economy logic. |
| Device certification (25+ devices) | **Not done** |
| Playtests | **Not done** |
| Performance against budget | **Not measured.** All budgets are targets. |
| Anti-cheat integrated | **No** |
| Penetration test | **No** |
| Store accounts, ratings, legal text, trademark clearance | **No** |
| Art, audio, VFX, UI widgets, animation, map, cosmetics | **Mostly missing; see each phase page.** |
| Signing keys and release pipeline | **Not created** |

## What the remaining work is

1. Install Unreal Engine, compile, fix the compile errors in the files marked "Written" (there will be some).
2. Build the screens, assets and the map that the briefs describe.
3. Run the engine tests, then multi-client tests, then device tests.
4. Contract the paid services (anti-cheat, voice, store accounts, hosting) and a lawyer.
5. Playtest, tune the economy with real data, measure and fix performance.
6. Repeat this report with real numbers.

See [phases 16 to 26](../phase16_26/README.md) for the per-phase table.
