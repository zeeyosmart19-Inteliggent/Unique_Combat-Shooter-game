# Product requirements: UNIQUE COMBAT

Created by ZEEYO. Status: draft for review. Figures marked *target* or *assumption* have not been measured.

## Product summary

An original third-person multiplayer battle royale on the island of Aurelia. Entrants drop from the Skybarge, loot, harvest, build and fight while the violet storm closes. Eliminated players are "out", never dead. World and factions: [art bible](../art/art_bible.md).

**Player count.** The design target is up to 100 players. It is not a promise. The advertised number is the highest count that has passed the capacity gate below, and no store page, trailer or menu may state more.

## Core loop

1. Queue, ready up, board the Skybarge.
2. Choose where to drop.
3. Loot and harvest.
4. Rotate with the storm; fight or avoid.
5. Build or use cover to win the fight.
6. Win or go out, see results, earn XP, return to the lobby.

## Design pillars

| Pillar | Means | Rejects |
|---|---|---|
| Readable fights | Silhouettes and threats are clear at range | Camouflage skins, effects that hide players |
| Build with intent | Building is a tactical choice with a cost | Endless structure spam |
| A living island | Landmarks, routes and seasons change the map | Flat, repeated space |
| Fair by design | Server decides hits, loot and money | Paid power, fake players |

## Target audience

Assumption, to be checked in playtests: players aged 13 and over who like competitive but non-gory shooters, on PC and then phones, playing 15 to 25 minute matches alone or with up to three friends.

## Supported platforms

| Stage | Platforms |
|---|---|
| Prototype | Desktop browser with keyboard and mouse |
| Vertical slice | Windows PC client, Linux dedicated server |
| Launch | Windows PC; mouse/keyboard and gamepad |
| After launch | macOS, Android, iOS, only after each passes its own device tests |

Cross-play is not promised.

## Accessibility

Required at launch: full remapping; sensitivity and invert per axis; toggle or hold for aim, crouch and sprint; subtitles; visual cues for important sounds; colour-blind options; UI scale; reduced motion and reduced flashing; no information carried by colour alone; text ready for translation.

## Session flow

Launch, sign in, lobby, choose mode, queue, staging, countdown, deployment, match, final zone, results, rewards, lobby. Every wait can be cancelled or times out with a clear message. Bots, where used, are labelled as bots. The server state machine is in `Rules/MatchFlow.h`.

## Prototype requirements

Goal: prove the loop is fun and readable. Offline against bots; it proves nothing about networking.

| ID | Requirement | Status |
|---|---|---|
| PRO-01 | Drop, loot, fight, storm, win or lose in one sitting | done |
| PRO-02 | Bots that move, fight and drive | done |
| PRO-03 | Several weapon classes with different handling | done |
| PRO-04 | Drivable vehicles with passengers | done |
| PRO-05 | Locker and shop using earned credits only | done |
| PRO-06 | Hands-on playtest by at least five people with written notes | not started |

## Vertical slice requirements

Goal: one short, polished, online match in the real engine.

| ID | Requirement | Status |
|---|---|---|
| VS-01 | Unreal project compiles and boots into a test map | not started |
| VS-02 | Two clients on one dedicated server for 30 minutes without a crash | not started |
| VS-03 | 16 clients finish a match; server frame time recorded | not started |
| VS-04 | One region of Aurelia with final-quality art | not started |
| VS-05 | One character with full locomotion and one weapon per class | not started |
| VS-06 | Loot, inventory, building and storm decided by the server | written, never compiled |
| VS-07 | Frame time measured on the lowest supported PC | not started |

## Launch requirements

| ID | Requirement | Status |
|---|---|---|
| LCH-01 | Capacity gate passed for the advertised player count | not started |
| LCH-02 | Solo, duos, squads and practice range | written, never compiled |
| LCH-03 | Full island with all named locations | greybox data only |
| LCH-04 | Accounts, parties, matchmaking, progression on real infrastructure | tested locally only |
| LCH-05 | Original art, animation, audio and interface, with licence records | not started |
| LCH-06 | Anti-cheat service and external penetration test | not started |
| LCH-07 | Accessibility list above, tested on real devices | rules tested only |
| LCH-08 | Ratings, privacy policy, terms and support reviewed by qualified people | not started |

## Capacity gate

Test in steps of 2, 16, 32, 50, 64, 80 and 100 clients. A step passes when, over 10 full matches at that size: server frame time P95 stays within the tick budget (33.3 ms at 30 Hz), there are no crashes, every match completes, per-player traffic stays within the [bandwidth target](../net/capacity.md), and testers report no unfair hits. Simulated clients may find limits; real clients confirm them. The advertised cap is the last step that passed.

## Launch scope

In: one island, solo, duos and squads, practice range, building, a small vehicle set, cosmetics only shop. Out at launch: ranked play, creator tools, voice chat unless moderation is staffed, mobile.

## Post-launch roadmap

Order, not dates; each step starts only when the one before is stable.

1. Stability, moderation and balance fixes.
2. Team objective mode and custom lobbies.
3. First season: one map change and new cosmetics.
4. Gamepad and macOS polish.
5. Mobile feasibility on real devices, then a go or no-go.
6. Ranked play, once the population supports it.

## Out of scope

Loot boxes, pay-to-win items, real-money trading, undisclosed bots, content copied from other games.
