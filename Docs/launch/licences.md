# Third-party licences

Unreal Engine is used under Epic's licence (royalty after the first one million US dollars of revenue per product; confirm the current terms). The backend uses only Node.js built-in modules (no npm packages), which keeps the list short. Anything below must be added to an in-game credits screen. This page lists software; art, audio and font files each get a row in the [asset licence register](../legal/licences/README.md).

| Component | Licence | Used for | State |
|---|---|---|---|
| Unreal Engine 5 | Epic EULA | the game | confirm terms |
| Node.js 24 | MIT | backend runtime | in use |
| Blender | GPL (tool only, output is ours) | asset tools | in use |
| Fonts | to be chosen | UI | **not chosen** |
| Anti-cheat, voice, store SDKs | vendor contracts | see their plans | **not integrated** |

`Tools/check_licences.py` does not exist; when dependencies grow, add a manifest check to CI.
