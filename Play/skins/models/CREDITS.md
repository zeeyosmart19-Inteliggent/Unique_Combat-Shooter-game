# Character, mask and drop ship credits

Every model in this folder was converted from a third-party model released under the
**Creative Commons Attribution 4.0** licence (https://creativecommons.org/licenses/by/4.0/).
The licence, title, author and source address come from each file's own embedded metadata
(Sketchfab export). The game names them in the Locker and the Shop as well.

| In game | Original model | Author | Source |
|---|---|---|---|
| Sentinel (default) | Modern Soldier | Blue Spirit | https://sketchfab.com/3d-models/modern-soldier-358b4fb07f0146cb9b9063342db5897a |
| Vostok | Military tactical suit (LowPolyGameReady) | DanlyVostok | https://sketchfab.com/3d-models/military-tactical-suit-lowpolygameready-ef698ce36b1545a78ce592dd3db4c7ed |
| Striker | Jumpsuit Low Poly Game Ready (Striker14) | DanlyVostok | https://sketchfab.com/3d-models/jumpsuit-low-poly-game-ready-striker14-da288adbddf949aa85962968732f0999 |
| Ranger, Sapper, Marshal | 3 soldier low poly (outdated) | buh | https://sketchfab.com/3d-models/3-soldier-low-poly-outdated-9b5bd75966764a87ae09c8b77e21f4c2 |
| Scarlet | Scarlet – Stylized Anime Girl 3D Character | agra_aoe | https://sketchfab.com/3d-models/scarlet-stylized-anime-girl-3d-character-58749ac0e661480282cf64a982914a11 |
| Gas, Ghost, Hockey, Ballistic and Monkey masks, Shemagh | Helmet Mask Shemagh Pack | 00amza | https://sketchfab.com/3d-models/helmet-mask-shemagh-pack-1d1889514b5047189d64ea690777134a |
| The drop ship (`ship.bin`, `ship.jpg`) | Spaceship | Darren McNerney 3D | https://sketchfab.com/3d-models/spaceship-70e786969e70447c86bc4168df8ccbcd |
| The healing potions, three sizes (`potion.bin`, `potion.jpg`) | stylized fantasy potion | sv1nks | https://sketchfab.com/3d-models/stylized-fantasy-potion-d6db484c07bb4a78af8b2df331b6f237 |

## Changes made (the licence asks that changes be noted)

Converted by `Tools/skins/import.mjs` (settings in `Tools/skins/models.json`):

- Each character was scaled evenly to 1.8 m tall, keeping its own proportions, and attached to the game's own skeleton (measured from its own joints) so it uses the game's animations. Striker's head and visor were lowered 1.9 cm to close a gap at the neck that is in the original file.
- The original hands were removed (the game draws its own hands that grip weapons).
- Meshes were simplified into three detail levels; textures were packed into one 2048 px atlas per character (JPEG).
- Broken or stretched pieces were removed; the Vostok headset was left out.
- Masks were placed and sized for the game's head and given vertex colours instead of textures.
- The drop ship (converted by `Tools/skins/ship.mjs`) was centred and scaled to 60 m long; its colour texture was resized to 1024 px (JPEG); its normal and roughness maps are not used; parts lit in its emissive map are drawn with the game's glowing material. Engine flames are added by the game.

- The potion (converted by `Tools/skins/potion.mjs`) was stood on its base, scaled to 32 cm tall (smaller sizes are drawn scaled down), simplified from 31,462 to about 3,000 triangles, and its colour texture resized to 512 px (JPEG); its other maps are not used.

The original .glb files are not included; they stay where they were downloaded.

## Motion capture

The clips in `Play/skins/anim/` (Running, Reloading, Strafe, Dying, Front Flip, House Dancing) come from Mixamo (Adobe), https://www.mixamo.com, supplied by the project's owner and used under Mixamo's terms, which allow the motions as part of a game. `Tools/anim/convert.mjs` keeps only the turns of the joints and the path of the hips. The original FBX files, with Mixamo's character mesh, are not included and must not be added to this public repository.
