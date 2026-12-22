# UNIQUE COMBAT Art Bible

Created by ZEEYO. This is the visual source of truth. When an asset and this document disagree, the asset is wrong or this document gets changed in review; nobody quietly does both.

Status: design direction, written before production art exists. Budgets are targets to be confirmed on real devices (see [performance targets](../phases/23_optimisation.md)).

## 1. World lore

**Aurelia** is a volcanic island that rose from the sea within living memory. Its rock holds *aurel*, a pale mineral that stores heat and light and gives both back slowly. Towns grew around it in a hurry: a black-glass harbour, terraced farms, a mountain survey line, a foundry built into a warm caldera. Then the deep seams began to overcharge. Every few weeks the island sheds that energy as a violet **storm** that closes in from the sea toward one calm point. The towns were evacuated. The buildings, vending crates and workshops still stand, lit and stocked, waiting.

The evacuation left three groups that all claim the right to come back. The **Tidewardens** ran the harbour and say the island belongs to whoever keeps its people safe. The **Emberwrights** ran the foundry and say it belongs to whoever can build on it. The **Frostline Survey** mapped the seams and say nobody should stay until the storms are understood. Years of argument settled nothing, so they agreed on a contest.

That contest is the **Unique Combat Circuit**. On each storm cycle the **Skybarge**, an old ore freighter hung with broadcast lights, crosses Aurelia and lets its entrants drop. They arrive with a Splitter tool and nothing else, take what the towns left behind, and build with what they can break loose. The storm is the arena wall: it picks a new centre each time, so no one owns the good ground. Circuit suits project an aurel field; when the field fails the suit recalls its wearer to the barge. Nobody dies on Aurelia. They are *out*, and they will be back next cycle.

The winning side directs the island's repair until the next Circuit, which is why the map changes between seasons: a Tidewarden season rebuilds the sea wall, an Emberwright season relights a furnace, a Frostline season opens a tunnel. Most entrants are not faction soldiers. They are cooks, riggers, climbers, students and show-offs who want to be seen. The tone is competitive, bright and a little theatrical: danger with good lighting, never cruelty, gore or real-world war.

**Names to use:** Aurelia, aurel, the Skybarge, the Splitter, the Circuit, "out" (not "dead"). Locations: Obsidian Harbor, Sunspire Resort, Quiet Pines, Frostveil Pass, Cinderworks, Ironhold Base, Dustwind Mesa, Maple Hollow, Goldfield Farms, The Understation.

## 2. Faction visual languages

L* is perceptual lightness (0 black, 100 white). Each faction owns a light, a dark and an accent at least 25 L* apart so it survives greyscale.

### Tidewardens (safety, harbour)
- **Shape:** long shallow curves, overlapping plates like a hull, asymmetric shoulder cape. Primary mass high on one shoulder.
- **Never:** nautical clichés such as anchors, skulls or tricorn hats.

| Role | Hex | L* |
|---|---|---|
| Deep tide (main) | #0F4C5C | 30 |
| Sailcloth (light) | #E8E1D0 | 90 |
| Signal amber (accent, 10% max) | #F2A541 | 74 |
| Wet slate (dark) | #16323A | 19 |

- **Materials:** waxed canvas (roughness 0.65-0.8), brushed brass only on fasteners, rope and webbing with visible weave. No chrome.

### Emberwrights (making, foundry)
- **Shape:** stacked blocks with chamfered corners, heavy forearms and apron, weight low. Reads as a wide trapezoid.
- **Never:** medieval blacksmith, horns or flames as decoration.

| Role | Hex | L* |
|---|---|---|
| Fired clay (main) | #8A2F1D | 33 |
| Soot (dark) | #2B2622 | 16 |
| Melt orange (accent, 8% max, emissive allowed) | #FF8A3D | 69 |
| Raw linen (light) | #C9B79C | 75 |

- **Materials:** thick leather (0.55-0.7), cast iron with rounded casting edges (metallic 1, 0.5-0.65), ceramic tile. Heat marks follow use, not random grunge.

### Frostline Survey (measuring, altitude)
- **Shape:** thin verticals, hexagonal quilting, instrument masts. Reads as a tall narrow diamond with a pack above the shoulders.
- **Never:** military arctic camouflage or astronaut suits.

| Role | Hex | L* |
|---|---|---|
| Rime (main) | #DCE6EA | 91 |
| Survey blue (dark) | #3E4C6B | 32 |
| Lichen (accent, 10% max) | #B7F34A | 89 |
| Gauge grey (mid) | #6F7F8C | 52 |

Lichen is close to Rime in lightness. **Always separate them with Survey blue**; hue alone fails the greyscale rule.

- **Materials:** matte ripstop (0.8-0.9), anodised aluminium (metallic 1, 0.35-0.45), frosted polymer. Subsurface only on true translucent parts.

### Rules for all materials
- Albedo sRGB 30-240; no pure black or white. Metallic is 0 or 1 except at blended dirt edges.
- Wear shows how a thing is used: handles, knees, hinges. Large, readable, painted at 1-3 cm scale; no film-grain noise.
- One emissive idea per asset. Peak emissive area under 5% of the visible silhouette.
- Enemies, loot and the storm get the strongest saturation. Terrain and walls stay under 55% saturation so players read in front of them.

## 3. Character proportions

Stylised-realistic: real anatomy, simplified planes, slightly larger hands and boots. **7.5 heads tall.** Standard height 180 cm, so one head is 24 cm.

| Landmark | Heads from top | Height at 180 cm |
|---|---|---|
| Crown | 0 | 180 cm |
| Chin | 1.0 | 156 cm |
| Shoulder line | 1.45 | 145 cm |
| Chest (nipple line) | 2.0 | 132 cm |
| Navel | 3.0 | 108 cm |
| Crotch | 3.85 | 88 cm |
| Wrist, arm down | 3.95 | 85 cm |
| Knee (centre) | 5.5 | 48 cm |
| Sole | 7.5 | 0 cm |

| Width | Masculine base | Feminine base | Neutral base |
|---|---|---|---|
| Shoulders | 2.15 heads | 1.85 heads | 2.0 heads |
| Waist | 1.35 | 1.15 | 1.25 |
| Hips | 1.45 | 1.5 | 1.45 |

- Hands are 108% and feet 110% of realistic size. Eyes are 110%; faces keep real bone structure and individual noses.
- All three bodies share one skeleton, one collision capsule and one hitbox set. **Body choice never changes gameplay.**
- Show a real range of ages, skin tones and builds. Practical clothing on every body; no armour that only exists to sexualise.

## 4. Silhouette-readability test

**Why 100 m:** at 1080p with the 90 degree hip camera a 180 cm player is about 17 pixels tall at 100 m; with the 70 degree aim camera, about 25. Detail does not exist at that size. Mass and value do.

1. Render the asset at 100 m, 1080p, hip and aim cameras, High and Low presets.
2. Convert to greyscale (luminance, no contrast boost).
3. Test on five plates: snow, forest shade, sand, night street, inside the storm.
4. Five people who have not seen the asset get **one second** per image.

**Pass** needs all of these:
- 4 of 5 people say "player" and which way it faces.
- Head, torso and legs are three separable masses.
- At least 20 L* between the player and the plate on 4 of 5 plates. The outline rim light may supply the fifth.
- Weapon class (long, short, none) is right 4 times out of 5 at **50 m**.
- The outline filled solid black still separates from the other outfits in its set.
- Nothing extends more than 25 cm beyond the base body, except capes and backpacks, up to 45 cm, behind only.

**Automatic fail:** colours that match foliage or rock well enough to act as camouflage; parts that suggest the head is somewhere it is not; transparency on the body.

## 5. Lighting

One sun, one sky, physical units. Exposure stays within 2 stops between indoors and outdoors so nobody is blinded at a door. **The darkest playable area must still show a Wet slate player at 30 m.**

| Biome | Feeling | Key light | Fill and sky | Haze |
|---|---|---|---|---|
| Coast (Obsidian Harbor, Sunspire) | Open, salt-bright | Warm white 5600 K | Cyan bounce from water | Light, blue-white |
| Forest (Quiet Pines, Maple Hollow) | Sheltered, expectant | Broken shafts 5200 K | Green-gold | Low ground mist under 2 m |
| Farmland (Goldfield) | Generous, exposed | Golden 4800 K | Pale blue | Pollen near only |
| Mesa (Dustwind) | Dry, hard-edged | White 5800 K, crisp shadow | Orange ground bounce | Warm, distance only |
| Snow (Frostveil) | Thin, silent | Cool 6500 K | Blue shadows, never black | Drift at ridge lines |
| Volcanic (Cinderworks) | Heavy, working | Dim sun plus orange practicals | Violet-grey | Smoke columns as landmarks |
| Interior (Ironhold, Understation) | Tense, readable | Practicals 4000 K | Cyan guide strips to exits | Almost none |

| Time of day | Sun angle | Key / fill ratio | Use |
|---|---|---|---|
| Dawn | 8-15 degrees | 3:1 | Warmup, first drop |
| Midday | 50-65 | 4:1 | Default competitive light |
| Golden hour | 10-20 | 5:1 | Feature playlists, key art |
| Dusk | 2-6 | 2.5:1, lifted ambient | Rotating, tested for fairness |
| Night | Moon 35 | 2:1, blue | Limited-time modes only, never ranked |

The storm is violet (about #7A3FF2) with white-hot edges. No other large object may use violet.

## 6. Interface language

Dark glass over the world: calm panels, sharp information, colour only where it means something.

| Token | Hex | Use |
|---|---|---|
| Glass | #0B1220 at 72% (88% when blur is off) | Panels |
| Cyan | #27E1FF | Interactive, selected, friendly |
| Magenta | #FF3D8B | Danger, enemy, destructive |
| Gold | #FFC857 | Reward, currency, victory |
| Text | #EEF5F8 | Body text |

- Cyan, magenta and gold never share one control. Never use colour alone: pair it with an icon, shape or word.
- Text contrast at least 4.5:1 on glass, 3:1 for text of 24 px and up. Minimum 18 px at 1080p, 14 pt on phones. Touch targets 44 pt.
- Corners: one 12 px chamfer, top right, on every panel. Others square. One hairline border, white at 12%.
- Motion 120-220 ms, ease-out, under 24 px of travel. Reduce-motion replaces it with a fade. Nothing flashes more than three times a second.
- HUD keeps the centre 40% of the screen clear except reticle, hit marker and prompts.

## 7. Wordmark

Two lines, **UNIQUE** above **COMBAT**, custom-drawn capitals. Build it on a grid where cap height is 10 units.

| Part | Spec |
|---|---|
| Stroke | 2 u vertical, 1.8 u horizontal |
| Letter width | 7 u; I is 2 u; M and Q are 8.5 u |
| Gaps | 1.2 u between letters, 1.6 u between lines |
| Corners | Square outside; the top-right corner of C, O, B, U and Q is cut at 45 degrees by 1.5 u |
| Signature | The Q tail is a storm arc: a quarter circle of radius 5 u that drops between the lines and ends above the M |
| Alignment | Both lines justified to the same width. Adjust the gaps, never the letters |
| Slant | None |
| Byline | "CREATED BY ZEEYO", 1.6 u caps, spaced 0.4 u, left-aligned 2 u below |

- **Colour:** #EEF5F8 on dark, #0B1220 on light. Only the Q arc may be cyan. One-colour versions must work.
- **Clear space:** 5 u on every side. **Minimum:** 120 px wide on screen, 30 mm in print. Below that use the **UC** mark: the U with the Q arc through its opening.
- **Do not:** add bevels, outlines, gradients, glow, distressed texture, slant, or place it on an unshaded busy image.
- A designer must draw the final vector, and a lawyer should run a trademark search on the name and the mark. "Unique" and "Combat" are common words, so the drawing carries most of the protection.

## 8. Forbidden-resemblance checklist

Compare against the ten best-known games in the genre plus anything a reviewer names. **One "yes" sends the asset back.**

- [ ] Would a fan of another game name that game within three seconds of seeing the black silhouette?
- [ ] Does it share a distinctive shape: a helmet visor, mask, hairstyle, animal suit, backpack or logo?
- [ ] Is the name the same, a pun on, or a translation of a known character, weapon, place or mode?
- [ ] Do the main colours appear in the same places as on a known character?
- [ ] Could a weapon be mistaken for another game's signature weapon, or a real branded firearm?
- [ ] Does an emote copy recognisable choreography, from a game, a film or a real person?
- [ ] Does a map location repeat another game's layout, landmark or name?
- [ ] Does a screen copy another game's arrangement, icon set or rarity presentation?
- [ ] Was another game's image traced, sampled, kit-bashed or used as a generator prompt?
- [ ] Does it resemble a real person without written permission?

Record what was compared and by whom. Changing the colours does not fix a shape problem.

## 9. Quality bar and budgets

Triangles are LOD0. "Set" is albedo, normal, ORM and an optional mask.

| Tier | Examples | PC tris | Mobile tris | PC textures | Mobile textures | Draw calls |
|---|---|---|---|---|---|---|
| Hero character | Player with outfit | 70,000 total | 25,000 total | Two 2K sets, 4K close-up option | One 1K set | 6 / 2 |
| Hero weapon | Held gun, Splitter | 25,000 | 8,000 | One 2K set | One 1K set | 2 / 1 |
| Hero landmark | Skybarge, furnace | Nanite, 1.5 M source | 30,000 | 2K tiling plus 2K unique | 1K tiling | 6 / 3 |
| Secondary | Crate, door, vehicle part, backpack | 8,000 | 2,500 | One 1K set | One 512 set | 1-2 |
| Building piece | Player-built wall | 1,500 | 600 | Shared 2K trim | Shared 1K trim | 1 |
| Background | Rock, sign, clutter | Nanite, or 1,500 | 500 | 512 or shared | 256 or shared | 1, instanced |
| Foliage | Tree / grass clump | 12,000 / 60 | 2,500 / 24 | Shared 2K atlas | Shared 1K atlas | 1, instanced |

- **Hero:** holds up filling half the screen. Unique design, hand-finished normals, full LOD chain, two review rounds.
- **Secondary:** holds up at 2 m. Reuses trim sheets and master materials.
- **Background:** holds up at 10 m. No unique materials.
- Texel density: 10.24 px/cm hero, 5.12 world, 2.56 distant. BC7 on PC, ASTC 6x6 on mobile.
- Nanite is a PC option. Every Nanite mesh also needs a mobile LOD chain.

## 10. Mood-board folders

Reference is private study material and never ships. Store it outside the game content.

```text
Art-Source/
  _moodboards/
    00_direction/        approved key images, max 12
    10_factions/         tidewardens/ emberwrights/ frostline/
    20_biomes/           coast/ forest/ farmland/ mesa/ snow/ volcanic/ interior/
    30_characters/       bodies/ faces/ hair/ fabric/
    40_weapons/          mechanisms/ materials/
    50_ui/               glass/ type/ icons/ motion/
    60_light/            dawn/ midday/ golden/ dusk/ night/ storm/
    90_avoid/            what we must not resemble, and why
    _sources.csv         file, origin URL, author, licence, date, added_by
```

At least 70% of each board must be from outside games: photography, architecture, industrial design, costume, geology. An image without a row in `_sources.csv` is deleted.

## 11. Naming system

| Thing | Pattern | Examples |
|---|---|---|
| Places | A material, weather or growth word plus a landform or use | Obsidian Harbor, Frostveil Pass, Maple Hollow |
| Weapons | A plain nickname plus the class | Tempest Minigun, Bastion Battle Rifle |
| Outfits | A trade or title, tied to a faction or the Circuit | Ridge Ranger, Field Medic |
| Items and systems | Island words, short and sayable | aurel, Splitter, Skybarge, Circuit |

Every new name is searched against other games and trademarks before use, and recorded with who checked it. No puns on or translations of known names.

## 12. Audio direction

Aurelia sounds like a working island that was left switched on: wind through rigging, distant machinery, loudspeakers from the Circuit broadcast. Each faction has a material voice: Tidewardens rope, brass bells and water; Emberwrights iron, ceramic and furnace rumble; Frostline thin chimes, instrument ticks and ice. Music is percussion from those materials under strings, sparse while exploring and tight in the final circle. The storm is a low rising hum that never masks footsteps. All recordings are original or licensed; no sound may imitate another game's signature cue. Mix rules and briefs: [audio and VFX](../audio_vfx/README.md).

## Artists must still produce

The wordmark vector, faction turnarounds, three base bodies, key art, per-biome lighting paintings, the icon set and every in-game model. Nothing in this repository is final art.
