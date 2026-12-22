# First run (greybox)

The code has **never been compiled**. Expect to fix compile errors on the first build.

1. Install Unreal Engine 5.5 (Epic Games Launcher) and Xcode (Mac) or Visual Studio 2022 with C++ (Windows).
2. Right-click `Game/UniqueCombat.uproject`, generate project files, then build the **Editor** target.
3. Open the project and press Play. No art or input assets are needed: shapes, items, controls, light and island are created in code.
4. Play alone against labelled test bots by opening this in the console: `open /Engine/Maps/Entry?MinPlayers=1?TestBots=15`

| Key | Action | Key | Action |
|---|---|---|---|
| WASD, mouse | Move, look | 1-5 / F | Item slots / harvest tool |
| Space | Jump, mantle, leave airship, open glider | B | Build mode (left click places) |
| Shift / Ctrl | Sprint / crouch (slide while sprinting) | Z C V N | Wall, floor, ramp, roof |
| Left / right mouse | Fire or use / aim | G | Change material |
| R / E | Reload / interact (hold for safes), leave vehicle | X / T | Drop item / swap shoulder |
| M / middle mouse | Map / ping | Q | Next seat in a vehicle |

F1 shows the debug overlay. Developer commands are in [dev/commands.md](dev/commands.md); `UCCreator` opens the character creator. Gamepads work with the defaults in `Rules/Input.h`.

To look at weapons: `uc.giveweapon 42 4`, `uc.range`, `uc.WeaponDebug 1`. Weather: `uc.weather 2`.

Optional, once the project opens: run `Tools/unreal/build_materials.py` from the Python console to make the shared materials. It has never been run, so check the Output Log.

With the backend running, use the console commands `UCLogin YourName` then `UCQueue solo`.

Backend: `cd Backend`, set `TOKEN_SECRET` and `SERVER_KEY` (32+ random characters each), then `npm start`. Dedicated servers need a source build of Unreal.
