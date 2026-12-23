# Browser game

UNIQUE COMBAT written in plain JavaScript and WebGL, playable offline against bots or online with a small group. It is not the Unreal game.

## Run

```bash
cd Play && python3 -m http.server 8765 --bind 127.0.0.1
```

Open <http://127.0.0.1:8765/>.

## Play on GitHub Pages

Friends can play at <https://uniquecombat.smartmathpro.app/>. GitHub Pages publishes the repository's `main` branch as it is (Settings > Pages: Deploy from a branch, `main`, `/ (root)`; the domain is in `CNAME`). `index.html` at the top of the repository sends visitors to this folder, and `.nojekyll` makes GitHub serve every file unchanged. Each push to `main` goes live within a few minutes without running any tests first, so run `node Tools/test_play.mjs` before pushing.

- GitHub Pages cannot run the game server. Online matches there use the cloud server named in `game/online.json` (see *Friends over the internet* below); with none named, the menu says online matches are off and every mode plays against practice bots.
- Credits, skins and settings are saved in each player's own browser.
- It needs a browser with WebGL 2 and a keyboard and mouse. The first match downloads the character models (about 40 MB), so it starts slower than on your own computer.

## Play online

```bash
node Play/net/server.mjs
```

Run that from the project folder and open <http://127.0.0.1:8770/> in two windows. Each joins on the PLAY tab; the first to join starts the match. Up to 8 players plus bots. Add `--lan` to let other devices on a network you trust join with the printed code. The connection is not encrypted, so do not expose it to the internet.

The server runs the same rules as the game and decides movement, hits, damage, loot, building and (when it is on) the storm. Clients only send what they press and where they look. Your own walking, falling, gliding and driving are also predicted on your computer and then corrected towards the server, so they respond at once. Your shots flash, sound and use ammo at once too, but the server alone decides hits and damage. It judges a shot against where other players were on your screen, up to 0.4 s back.

Every living real player's name shows above their head for the whole match, at any distance and through walls, with the distance beyond 30 m. Bots have no label. The server sends distant players' positions for this, so everyone can always see where everyone is.

Picking up, opening crates, healing, building, getting in and out of vehicles, rockets and grenades also show at once. Each is sent to the server, which checks reach, cost and whether it is still possible, and answers yes or no; a no is undone on your screen.

### Friends over the internet

The same server runs on [Render](https://render.com)'s free plan, so friends can join from the GitHub Pages site wherever they are:

1. On render.com, sign in with GitHub, choose **New > Blueprint** and pick this repository. `render.yaml` sets everything up (Node, `node Play/net/server.mjs --cloud`, health check `/ping`).
2. Optionally fill in `UC_JOIN_CODE` with a code to share with friends (letters, digits, spaces, `_` and `-`, up to 16); it stays in Render, never in the repository. Leave it empty and anyone with the address can join.
3. Put the service's address (such as `https://unique-combat.onrender.com`) in `"server"` in `game/online.json` and push.

Then everyone opens the site, types a name (and the code) under ONLINE and presses Join; the first to join presses Start match. The server only lets in pages from its own address and the `sites` in `game/online.json` (add more with `UC_SITES`), at most 8 players and 64 open connections, and it closes connections that do not join within 15 seconds.

The first player to join (★) picks the mode and the number of bots. In Duels everyone may choose side 1 or 2 before the start, from 2v2 up to 4v4; bots fill the empty places. Free for All, Build Mode, Gun Game, Moon Snipers and Rocket Rumble can be joined while they are running. In online Battle Royale you have one life. Which modes run online is set by `net` and `late` in `MODES` (`game/config.js`); the rules are the same file for browser and server (`game/arenas.js`). After an update the server must be deployed again, or the page says it runs an older version and has no mode choice.

- The free plan sleeps after 15 minutes with nobody connected. The page wakes it and says so; that takes up to about a minute.
- After a push that changes shared rules, redeploy the server on Render (**Manual Deploy → Deploy latest commit**). It has not been seen to redeploy by itself. A match running during a deploy ends.
- Measured on this Mac, a match with 8 players and 20 bots costs about 0.65 ms of work per tick and 325 MB of memory. The free plan has 512 MB and a fraction of a processor; check a full match there before relying on it.

## Bot difficulty

Settings, **Bot difficulty**: Easy (default), Normal or Hard. It changes only what bots do to people: aim, fire rate, reaction time, damage and cover building. In one test a single bot took 5.8 s to eliminate a still player at 25 m on Easy, 2.7 s on Normal and 1.6 s on Hard. Online matches use Easy.

## Beacon Control rules

First to 75 points, six minutes. Each enemy bot copies the skill and weapons of one on your side. Teams respawn in waves; the trailing team's waves come sooner, with a full shield when 20 or more behind. New arrivals are protected for 2.5 s or until they fire.

## What is new to try

| Move or feature | How |
|---|---|
| Slide | Sprint, then crouch |
| Jump pads (teal discs, teal dots on the map) | Walk on one |
| Supply drops (gold on the map) | First after 60 s; open for a legendary weapon |
| Elimination callouts | Two or more within 9 s |
| Coastline saloon car (one in each town) | Walk up and press E; closed car with tinted glass |
| Water splashes, rings and wakes | Walk, swim, drive or shoot into water |
| Build and break effects | Build a piece; shoot or pickaxe it until it breaks |
| Reload, pickaxe, jump, landing and weapon-swap motions | Reload (R), swing, jump, change slots |
| Power lines | Along the country roads between towns |
| Trees | Spruce with real needle boughs, oak bark with deep furrows, natural leaf greens |
| Lived-in houses | Walk round the back and sides: air conditioners, bins, an electric meter, a garden hose, foundation vents, a satellite dish on some; stone houses are natural stone colour |
| House interiors | Go inside any house: skirting boards and cornices, radiators under the windows, wall sockets, a light switch by the door, a tiled kitchen splashback with a cooker hood, kettle, toaster and utensils; softer indoor light, finer floorboards, smooth ceilings |
| Realism pass | Deeper clothing folds; worn metal and plastic edges on guns; car paint with a clear coat, metallic flake and road dust; blockier, layered rocks; oak crowns shaded lobe by lobe; gunshot echoes, five shot variants per gun, brass clinks, bullet hit sounds (dirt, wood, stone, metal) and a geared engine sound |
| Furniture | Rounded sofas with cushions, a TV on a stand, bookshelves, a set dining table with chairs, beds with pillows and throws, wardrobes, a desk with a laptop |
| Bathrooms | Every house and cabin has a tiled bathroom (bath with shower curtain, toilet, vanity with mirror, towel rail); barns have a small washroom |
| Doors | Walk up to any door and press E to open or close it; it swings on its hinges. Front doors start shut, inside doors open. A shut door blocks people and bullets; bots open doors they reach. Online the server decides and everyone sees the same doors |
| No storm | `STORM_ON=false` in game/config.js: no shrinking circle and no storm damage, offline or online. Set it to `true` to bring the storm back |
| New sounds | Gunshots built from layers (crack, blast, low punch, mechanism, echo); distant shots arrive late and duller. New explosions, footsteps on grass, floors and water, reload clicks, pickaxe hits, and new music. All generated in code in game/soundfx.js; no recordings |
| Building | Free and unlimited (no chopping trees; `BUILD.cost` in `game/config.js`). Z wall, X floor, C ramp, V roof, U cover, N box (four walls and a roof), M ramp rush (ramp with a wall at the top) switch straight to build mode with that piece; click or hold to place; 1–6 go straight back to that gun, ready to fire. R rotates, T takes down your own piece, Q toggles build mode. The map is on Tab now, and the practice range resets its targets with Y. Online, the server caps building at 12 pieces a second (bursts of 14) and 600 standing pieces each |
| Bots and animation | Bots strafe in short uneven bursts, plant their feet to shoot at range, aim roughly at first and better as they track you, crouch behind fresh cover, and box in to heal. Characters flinch when hit, lean into strafes, shift their weight when standing, and crumple sideways when eliminated. Taking out whoever last eliminated you shows REVENGE |
| Vehicle feel | Bodies sit on springs: they squat when you accelerate, dip when you brake and roll out in turns while the wheels stay planted; boats lift the bow with speed. Sliding (sideways, handbrake, hard braking) leaves tyre marks for 40 seconds, with tyre smoke and a screech; brake lights glow on the Coastline and Trailhawk. Looks and sound only (`game/vehfx.js`), so online physics are unchanged |
| Movement | Feet stay planted and lead the body; hips, chest and head follow with weight. Leaning, landing, hits, reloads and falls are worked out from what the person is doing (`skins/motion.js`, `skins/rig.js`, `skins/ragdoll.js`) |
| World | Clouds with volume that drift, softer light and film-like colours, thicker grass with wild flowers that bends under people, clear shallow water with foam, see-through windows, and street lamps and lit windows at dusk and night |
| Emotes | Hold **Y** for a wheel of 12 original emotes, tap it to repeat the last one. Moving, shooting, aiming or being hit ends it. Rules in `game/emotes.js`, poses in `skins/emoteposes.js`; other players see them online once the server runs this version |
| Dances | House Dance and Front Flip are bought in the shop with match credits and played with **B**; press again for the next one you own. Both are recorded motion |
| Recorded movement | Running, side-stepping, reloading and falling when eliminated use motion-capture clips (Mixamo) on every character, people and bots alike. Only the turns of the joints are used, never the mesh, so nobody changes shape. Played by `skins/clips.js`, made by `node Tools/anim/convert.mjs <folder with the FBX files>` |
| Editing builds | Look at a piece you built and press **G**: a wall becomes a door, a window, a half wall and a wall again; cover gets a gap or half height; floors a hatch or one of four halves; ramps and roofs turn. Teammates' pieces too. There is no limit on how many pieces you can have (`game/editpieces.js`) |
| Modes | Battle Royale against 139 bots, duos and squads; Free for All (100 fighters, respawns, first to 25); Build Mode (nobody else, no damage, no clock); Duels 2v2 (an arena 56 m in radius, the island's is 560 m; first to 3 rounds); Gun Game; Moon Snipers; Rocket Rumble; Infection; Beacon Control; Practice Range. Rules in `game/arenas.js` and `game/modes.js` |
| Full island | Bots far from every person take longer steps, so 140 people cost about 1 ms more per picture than an empty island (measured on this Mac at Ultra, 2048 x 1536: 14.5 to 17 ms). Bots give up on things they cannot reach, free themselves when boxed in, and look for each other once fewer than 50 are left |
| Menu | Your own character stands on the island in what you chose in the locker (`game/lobby.js`) |
| Graphics: Ultra | New default: full Retina resolution (up to 2x) and a 3072 shadow map. High is 1.5x and 2048, Fast is 1x and 1024. The frame-rate guard still lowers resolution if frames get slow |
| Frame rate | When frames get slow the picture steps down through five levels (`PACE` in `game/render.js`: fewer pixels, then fewer edge samples, then no soft light) and stays there; it only goes back up after a long good spell. A window you are not looking at draws the menu about 5 times a second and a match about 10 times a second, so a forgotten tab no longer uses the graphics card. |
| Hands, sleeves and masks | Sleeves of all seven characters are lined up with their hands when the file loads (`rigStraight` in `skins/rig.js`). The glider's bar follows the hands. Full-head masks hide the helmet under them. Feet tilt with ramps and hills (`footSlope` in `skins/motion.js`). |
| Respawn from the sky | In Free for All, offline or online, you drop back in 3 seconds after being eliminated, about 110 m up over a quiet dry spot with the glider open. In Free for All bots come back too. In Battle Royale (alone, duos, squads) you have one life. Which mode does what is set in `MODES` in `game/config.js` |
| More trees | 1,220 trees (500 more than before); the count is `TREE_COUNT` in `game/world.js` |
| Grass, water, buildings | Grass has sun-dried patches, a mix of blade shades and some dead straw blades; rivers are murky olive-green with calmer glints; houses have rain gutters and downpipes |
| 3D characters | Seven characters converted from the CC BY 4.0 models you supplied, re-posed onto the game's skeleton so they use all its animations, with their own textures and three detail levels. A soldier, Sentinel, is the free default; the others are bought in the Shop with match credits and equipped in the Locker. Every bot wears one of them, offline and online. Credits: `skins/models/CREDITS.md`, the Locker and the Shop. Converter: `Tools/skins/import.mjs` (settings `Tools/skins/models.json`) |
| Masks | Six masks in the Shop (gas, ghost, hockey, ballistic, monkey, shemagh), bought with match credits and worn over any character from the Locker; sized to each character's head. Online, others see your mask |
| Gun feel | Recoil climbs over a few frames in a pattern each gun keeps and settles back after you let go (minus what you already pulled down); the first shot is the most accurate and long bursts open the spread up (the crosshair shows it); tracers fly at bullet speed; shots passing close crack or whiz; small camera punch; aim sways a little while aiming down sights, more with long guns. Numbers in `FEEL` (`game/gunfeel.js`) and `BLOOM` (`game/game.js`) |
| Running and walking | Stride and cadence follow speed so planted feet no longer slide (measured: 0 mm while a foot is down at 6 m/s); hips ride over the planted leg when walking and squat then rise in flight when running; characters lean into turns. Numbers in `GAIT` (`skins/human.js`) |
| Build pieces | Walls, cover, floors, ramps and roofs are framed like real lumber: studs, plates and a diagonal brace behind boards with staggered joints and nails on walls; joists under deck boards on floors; stringers under the ramp boards; rafters, sheathing and overlapping shakes with a ridge cap on roofs |
| Weapons | Walnut wood and flat-dark-earth polymer instead of orange and bright tan; the rarity colour is now a faint painted mark on the gun in your hands (menu icons keep the full colour) |
| Shooting, aiming and reloading | Recoil is a spring that drives the gun into the shoulder, overshoots a little and settles; it is stronger for shotguns, snipers and pistols; chest and head move with each shot. Aiming raises the gun in an arc with a cheek weld and a slight forward lean. Shotguns reload shell by shell: a red 12-gauge shell goes from a belt pouch into the loading port, four times. The head looks down at the gun during a reload |
| Moving | The gun lags slightly behind fast turns and sways with each step; the body leans into starts and back on stops; turning on the spot makes the feet step around instead of sliding |
| Less bounce | The hips now rise about 4 cm per step instead of about 14 cm; the knees flex a little more mid-step so the feet still reach the ground |
| Bots | Bots no longer bunny-hop in fights (they jump only sometimes, to dodge right after being hit), fire automatic weapons in bursts of 3-6 shots with pauses to bring the gun back on target (shorter bursts at long range; measured over 24 test fights, they deal about 15% less damage to you than before), turn their bodies smoothly instead of snapping, take a moment to change direction, and level their view again after a fight. Settings in `BOTREAL` |
| Vehicle handling | The steering wheel takes about a third of a second to reach full lock and returns to centre faster. Turning follows the front wheels' angle, so cars turn tightly when slow and run wide when fast, limited to about 1 g of tyre grip (the handbrake lets the rear slide). Coasting slows by rolling resistance and air drag instead of a fixed fraction per second. Settings in `VREAL` |
| Vehicle lights | White reversing lamps light when a car rolls backwards; headlamps glow on cars with a driver at dusk and at night (next to the existing brake lights) |
| Drop ship | The airship is replaced by a spaceship (the "Spaceship" model by Darren McNerney 3D, CC BY 4.0) with its own texture, glowing panels, three flickering engine flames and a slow bank and bob. You leave through a bay under its belly with the ship's own speed (30 m/s), which air drag takes off over a few seconds, and start falling from a standstill instead of instantly falling fast |
| Skydiving | Leaving the ship you tumble forward into a belly-down arch: knees bent and apart, elbows bent with the hands near your head. Hold W to dive head-down with legs together and arms swept back. You bank into the direction you steer, and arms and legs flutter in the wind, harder in a dive |
| True character shapes | Every 3D character keeps the shape it was made with: each is scaled evenly to 1.8 m tall and gets its own skeleton measurements (hips, legs, shoulders, arm lengths) taken from its own joints, instead of being stretched onto one shared body. Hands now reach the gun on every character, and on long guns the support hand slides back along the gun when the arm is short. Striker's head no longer floats above the collar |
| Masks for each character | In the Locker, pick a character, then its mask: every character keeps its own, the outfit cards show which mask each wears, and a close-up preview shows the face with the mask on. Buying a mask puts it on the character you wear |
| Potions and fruit | Pick up food with E to heal at once, more the bigger it is: strawberry +5, apple +8, banana and pear +10, orange +12, grapes +14, mango +18, coconut +20, pineapple +30, watermelon +40 health (no fruit heals more than 40), and the "stylized fantasy potion" model (by sv1nks, CC BY 4.0) in three sizes: small +22, potion +35, large +50. You drink or bite with the hand at your mouth for about a second, and can keep walking. Fruit lies under trees (coconuts under palms), potions turn up with the other floor loot. Food stays on the ground when you are at full health. Online, the server decides the healing |
| Character fixes | Fixed holes and floating parts on the 3D characters: the converter used to delete pieces it thought were too far from their bone (jacket sides on Scarlet, hip gear on Sentinel, boot toes on Ranger and Sapper). Those are now kept and fitted to the right limb. Vostok's kneepads, on bones with their own names, now move with the knees |
| Admin panel (hidden) | Press `/`, type `/admin login` and the code you were given, press Enter. The panel adds any number of credits (◆) or battle-pass XP, unlocks everything, and has 15 cheats: god mode, infinite ammo, rapid fire, one-shot kills, speed boost, super jump, freeze bots, invisible to bots, full health and shield, Legendary loadout, teleport to the crosshair, eliminate all bots, supply drop, time of day. `/admin` reopens it, `/admin logout` turns everything off |
| Faster drawing | Parked cars share one model and lose detail with distance; rounded boxes use 60% fewer points. About half as many points to draw as before |

## What is where

| File | Holds |
|---|---|
| `game/config.js` | Data: lighting presets, modes, default settings, quests, achievements |
| `game/settings.js` | Settings screen, pause, key rebinding, gamepad, captions, music |
| `game/modes.js` | Duos, squads, revives, Beacon Control, practice range, career |
| `game/arenas.js` | Free for All, Build Mode, Duels, Gun Game, Moon Snipers, Rocket Rumble, Infection |
| `game/editpieces.js` | Shapes a build piece can be edited into; the server runs it too |
| `skins/clips.js`, `skins/anim/` | Motion-capture clips and their player |
| `game/extras.js`, `game/extras-view.js` | Slide, jump pads, supply drops, callouts |
| `game/gl.js`, `game/render.js`, `game/textures.js` | Lighting, sky, shadows, materials and generated textures |
| `game/gunmodels.js`, `game/vehiclemodels.js` | Weapon and vehicle shapes, including the saloon car used both parked and driveable |
| `game/waterfx.js` | Client-only water effects: splashes, droplets, ripple rings, wakes (settings in `WATERFX`) |
| `game/buildfx.js` | Client-only build and break effects: sawdust, splinters, tumbling planks (settings in `BUILDFX`) |
| `skins/helmets.js` | Sculpted helmets, masks and shoulder plates for the armoured skins |
| `net/` | Game server (`server.mjs`, `host.js`, `sim.mjs`, `ws.mjs`) and browser client (`client.js`, `actions-client.js`) |
| `skins/human.js` | Bodies, faces, hair, clothes, hands, poses and motions (keyframes `ANIM_PICK`, `ANIM_RELOAD`) for every character |
| `skins/` | The 27 older skins (bots and fallbacks); `skins/preview.html` shows them all |
| `skins/models/`, `skins/models.js`, `game/modeloutfits.js` | Converted 3D characters and masks, their credits, drawing, outfit list, prices and bot picks |
| `game/gunfeel.js` | Client-only gun feel: recoil spring, camera punch, aim sway, flying tracers, near-miss sounds |
| `game/buildpieces.js` | Build pieces: framed walls, decks, ramps and shingled roofs (settings in `BUILDP`) |
| `game/admin.js` | The hidden admin panel and its cheats |
| `skins/dropship.js` | The drop ship: loads `skins/models/ship.*` (made by `Tools/skins/ship.mjs`), engine flames, bank and bob (settings in `DROPSHIP`) |
| `game/food.js` | Draws food: loads `skins/models/potion.*` (made by `Tools/skins/potion.mjs`), models the fruit, and the drink / eat pose (settings in `FOODVIEW`, `FOODPOSE`). How much each heals is in `FOOD` in `game/game.js`, which the server runs too |

## Tests

`node Tools/test_play.mjs` checks the data and rules (the admin code is not written in the repository: the test uses a stand-in, or the real code if you set `UC_ADMIN_CODE`); `node Tools/test_net.mjs` runs a real server with test players and tries to cheat. In the browser console, `UC_selftest()` plays every mode on fast-forward and returns any errors. `node Tools/balance_beacon.mjs 40` plays 40 Beacon Control matches with bots on both sides and prints the scores.

## Manual test plan

| Check | Expected |
|---|---|
| Locker, pick any skin, drop in | You wear it; every bot wears one of the seven 3D characters |
| Long coat skin: run, crouch | The coat moves with the legs |
| Settings, rebind Forward | New key moves, old key does not |
| Press Esc or P in a match, then Resume | Match freezes, then continues |
| Duos: let a bot knock you down | You crawl; your teammate can revive you |
| Beacon Control | Score rises while your team holds the ring; you return with your team's next wave |
| Practice Range, press N | Targets reset; no XP or credits |
| Settings, Night and Dusk | Players remain visible |
| Shoot into a lake, then jump in | Droplets fly up, rings spread on the surface; swimming leaves a wake |
| Build a wall and shoot it until it breaks | Splinters on each hit; planks burst out, bounce and settle, with dust |
| Reload an assault rifle and watch the off hand | Gun tilts; hand pulls the magazine, fetches a new one from the belt, racks the handle |
| Drive a Coastline car | Same controls as the jeep; faster on roads |
| Drop in with the default outfit; look at the player from behind and the front | Sentinel soldier, solid all round, textured, holding the gun with the game's hands |
| Shop: buy a skin and a mask, then open the Locker | Credits go down by the price; both appear in the Locker and are worn in the next match |
| Hold fire with the assault rifle, then let go | The view climbs and drifts to one side, then settles most of the way back; the crosshair opens up during the burst |
| Sprint past a wall and watch your feet | Each foot stays put on the ground while it carries weight; no skating |
| Build a wall (Z), a ramp (C) and a roof (V); walk round them | Boards and nails on the front of the wall, studs and a brace behind; the ramp has boards on stringers; the roof has overlapping shakes |
| Reload the pump shotgun | The left hand takes a red shell from the belt and pushes it into the port under the gun, four times |
| Aim in and fire one shot, then turn fast | The gun rises in an arc to the cheek, kicks back into the shoulder and settles; it trails behind the turn |
| Walk and sprint, watching your character's head | It rises and falls only a little, about 4 cm |
| Drive the Trailhawk flat out and steer hard | It runs wide instead of turning on the spot; at walking pace it turns tightly |
| Reverse a car, then set Settings › Time and weather to night and get in | White lamps at the back while reversing; headlamps glow at night |
| Fight a bot with an assault rifle | It fires short bursts with pauses and does not keep jumping |
| Drop in and look at the ship, then press Space | A textured spaceship with engine flames; you drop out from under it, carried forward at first, then tumble into a belly-down arch |
| Hold W while falling, then steer left and right | Head-down dive with arms back; the body banks into each turn |
| Locker: pick Scarlet, then the Hockey Mask; pick Striker, then the Gas Mask | Each card shows its own mask; the preview shows the face with that mask; in a match you wear the mask of the character you chose |
| In a match, lose some health, walk to a fruit under a tree or a potion, press E | Health goes up by the amount in the prompt; the character lifts it to its mouth; at full health it stays on the ground and says so |
| Press `/`, type `/admin login wrong`, Enter | Nothing opens |
| Press `/`, type `/admin login` and the code, Enter; add 5000 credits | The panel opens; credits go up by 5000 at once |
| In an online match, tick God mode | It refuses: online the server decides health and hits |

## Known limits
- The drop ship's normal and roughness maps are not used, so its panels look flatter than in the original; it has no engine sound of its own. The bay is a drop point, not an opening in the model.
- Vehicle handling, bot behaviour and the walking bounce were tuned by numbers and short tests here, not long play. Headlamps glow but do not light up the road. The Dirt Hopper and the Skiff have no brake, reversing or head lamps.
- The admin panel is a cheat code, not security: it runs in your own browser, so anyone who reads the page's code can turn the cheats on without the code. The code is stored only as a SHA-256 fingerprint. Match cheats work in offline matches only; credits, XP and unlocks change only this browser's own save.
- Recoil, aiming and reload motions were checked as still frames and in short tests here, not by long play. Pistols and rifles still use the magazine reload; only shotguns load shell by shell.
- Most of the 3D characters' own hands are replaced by the game's hands, so gloves can look different from the sleeves.
- Scarlet's stylised short arms do not quite reach: when she drinks, the potion stops a little in front of her face, and her hands may fall short of her belt when reloading.
- Food heals only health, never shield. Online, only you see your own drinking pose; other players do not. Fruit is modelled in code, not from scanned fruit.

- Doors cannot be locked or broken, and shut doors give no sound through them; bots only open doors, never close them.
- Indoors, soft corner shading only counts surfaces that rise clearly off a wall, so very shallow creases are not darkened; sun shafts stay off indoors.
- Furniture is still built from simple rounded shapes, not detailed models.
- All sounds are synthesised in code; they are not recordings of real guns. Only listened for on this Mac.
- The game was only measured on this Mac (Apple M5). Low Power Mode and running on battery slow it down a lot.
- Online play has been tested only between two tabs on one computer. Prediction was checked with a 150 ms delay added each way, not on a real network: gliding stayed within about 0.5 m of the server for 95% of the time and driving within 0.6 m. Rockets and grenades went off within 2 m of the server's explosion. Damage, health from healing, crate contents and dropped weapons still arrive after the delay.
- Rockets and grenades hit people where the server has them, not where you saw them, so a fast target can dodge an explosion you saw connect.
- Shot timing trusts the view time a client reports, within the 0.4 s limit, so a modified client could always use the full 0.4 s.
- Online matches are free-for-all with standard weapons, give no XP or credits, and have no accounts.
- A modified client could still see nearby enemies through walls, because the server sends everyone within 420 m.
- Not tested with a physical gamepad, on a phone, or on any other computer. There are no touch controls.
- Sound has not been checked by ear.
- The range movement course is four build pieces, not a designed course.
- Progress and credits are stored in the browser and can be edited by the player.
- Bots do not build in Beacon Control.
- Online modes: Battle Royale, Free for All, Build Mode, Duels, Gun Game, Moon Snipers, Rocket Rumble and Infection. Royale Duos and Squads, Beacon Control and the Practice Range are offline only. A match holds up to 8 people plus up to 39 bots, because the free server has not been tested with more. The host can end a match for everyone from the lobby (leave the match first).
- In a recorded fall next to a wall or in the air, the ragdoll is used instead of the clip. The Front Flip is played on the spot; it does not carry you forward.
- Converted characters: heads are part of the body mesh, so they turn with the chest, not separately; the original hands are replaced by the game's own; masks are placed and sized automatically, so some sink into big hair or helmets (the shemagh on Scarlet). Sentinel's close-up detail level is 79,000 triangles, to keep its texture clean.
- Skins and masks bought in the Shop are stored in this browser like the credits. The online server accepts any known outfit or mask a player names; it has no accounts to check ownership against.
- At a full sprint (8.2 m/s) a planted foot still slides about 5 cm per step, because the legs cannot reach a real sprint stride; walking, crouching and jogging slide 0–2 cm.
- Gun feel (recoil spring, tracers, near-miss sounds) was tuned by numbers and in short tests here, not by long play.
- Characters use lighter shapes beyond 14 m and 45 m, and vehicles beyond 32 m.
- Resolution drops by itself when the graphics card cannot keep up. Speed was measured on one Mac only.
- For about 25 seconds after the page loads, models are still being prepared, so a match started at once can stutter.
- Legs can still poke through long coats in some poses.
- Water is a flat surface with moving normal detail and ripple rings, not real waves or refraction. Splashes are particles.
- Riders in the closed Coastline car are hidden behind tinted glass; it has no modelled interior.
- During a reload the gun's own magazine stays drawn while the hand holds the loose one. Other players' reloads are not sent online, so they are seen only offline and for yourself.
- Motions are made in code from keyframes and foot placement, not motion capture.
- Building a high-detail face or body takes about a second the first time it is needed.
