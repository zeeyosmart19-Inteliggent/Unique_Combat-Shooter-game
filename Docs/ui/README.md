# UI framework, theme and screens

Status: logic tested (`Tools/rules_tests/p16.inc`), screens not built. Building the widgets needs Unreal Engine with UMG and Common UI.

## Rules every screen follows

* Text is always a string-table key, never a literal. `Docs/localization/strings_en.csv` is the source; `Tools/loc_check.py` fails when a key used by code is missing.
* Touch targets are at least 48 dp, body text contrast is at least 4.5 to 1, text can grow 40% (translations) and then double (text size setting).
* The UI budget is 1.5 ms on a PC and 3 ms on a phone. Nothing ticks: widgets update on events from `UUCFrontEnd` and the view models.
* No tokens or personal data in logs. Server error codes map to messages through `ErrorKey` and an unknown code shows the generic message.
* The server owns every number shown: price, balance, ownership, queue state, match results.

## Theme

Original look: deep sea at night with warm lamp light (Aurelia is a coastal island).

| Role | Colour | Used for |
|---|---|---|
| Ink | `#0B1622` | backgrounds, text on bright buttons |
| Warm white | `#F4F1EA` | body text on ink |
| Sea glass | `#2FD6C3` | links, selected state, focus ring |
| Ember | `#FF7A3D` | primary button, warnings |

Measured contrast: warm white on ink 16.2, sea glass on ink 10.0, ember on ink 7.0, **warm white on ember 2.3 (fails)**. Primary button labels therefore use ink on ember.

## Screen list and state

Splash, update/maintenance, login, terms (versioned), name selection, lobby, play panel, settings, profile popup, notification centre, shop, locker, career, friends and party, in-match HUD, emote wheel, pause-free in-match menu, results. The flow between the first six is a tested state machine (`EntryNext`) with no dead ends and a Quit that always works.

## HUD

Thirteen elements, solved by `LayoutHud` for any screen size, with safe areas and a compact set under 500 dp tall. Largest scale at which nothing overlaps or leaves the safe area:

| Screen | 16:9 1080 | 16:9 720 | 16:10 | 21:9 | 4:3 | phone 19.5:9 | phone 20:9 | phone 16:9 | tablet 4:3 |
|---|---|---|---|---|---|---|---|---|---|
| Max HUD scale | 1.40 | 1.27 | 1.29 | 1.40 | 1.03 | 1.13 | 1.04 | 1.10 | 1.12 |

## Art needed from artists

Icon set (about 120 icons: items, ammo, status, ping types, emotes), the Aurelia logo and splash art, 3D lobby stage (character platform, backdrop), button/panel 9-slice skin, loading screen illustrations (at least 6), banner set for levels, rarity frames (5), font licence (one body font with Latin, Cyrillic and a CJK fallback; a font must be chosen and its licence checked before shipping).
