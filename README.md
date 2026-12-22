# UNIQUE COMBAT — created by ZEEYO
Original battle royale (design target: up to 100 players, **not yet capacity-tested**) built for Unreal Engine 5, dedicated Linux servers and a custom backend. Requirements: [Docs/product/PRD.md](Docs/product/PRD.md).
Status: game code written for most phases, **never compiled in Unreal**. See [Docs/STATUS.md](Docs/STATUS.md).

## Play in your browser
<https://uniquecombat.smartmathpro.app/> is the browser version ([Play/README.md](Play/README.md)), against practice bots or, with friends, online through the game server on Render (`render.yaml`). GitHub Pages publishes the `main` branch as it is, so every push goes live within a few minutes.

## Layout
- `/Game` UE5 project (Phase 02)
- `/Backend` services (Phase 15)
- `/Tools` build and test scripts
- `/Art-Source` DCC source files (Git LFS)
- `/Docs` architecture, standards, decisions, risks, legal

## Setup
1. Install Git and Git LFS, then `git lfs install`.
2. Clone, read `Docs/architecture/00_overview.md` and `01_authority_model.md`.
3. Phase 02 adds engine setup (UE 5.5+, source build for server targets, Visual Studio 2022 or Xcode).

## Rules
Original content only (`Docs/legal/original_content_policy.md`), server authority, data-driven design, honest testing.

## Check it
`bash Tools/test_all.sh` runs every test that does not need Unreal.

Current state: see [Docs/STATUS.md](Docs/STATUS.md). First build: see [Docs/FIRST_RUN.md](Docs/FIRST_RUN.md).
