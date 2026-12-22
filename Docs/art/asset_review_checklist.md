# Asset review checklist

Copy this into the pull request for every asset. **Any unticked box in sections 1 or 2 blocks the merge.** Others need a named owner and date.

Asset: ____ Tier: hero / secondary / background. Author: ____ Reviewer (not the author): ____

## 1. Rights
- [ ] Made by us, or the licence is saved in `Docs/legal/licences/` and allows use in a shipped game
- [ ] AI tools used are named, and their terms allow commercial use
- [ ] No trace, sample or extract from another game
- [ ] Every item in section 8 of the [art bible](art_bible.md) answered "no". Compared with: ____
- [ ] No real brands, real people, flags, or religious or hate symbols

## 2. Fair play
- [ ] Passed the 100 m greyscale silhouette test (attach the image)
- [ ] No camouflage, transparency or false head shape
- [ ] Collision and hitboxes match the base body exactly
- [ ] Looks no harder to spot on Low than on High

## 3. Direction
- [ ] Faction shapes, palette and material ranges followed
- [ ] Proportions match the 7.5-head sheet
- [ ] Reads correctly in midday, dusk and inside the storm
- [ ] Emissive under 5% of the silhouette; no violet outside the storm

## 4. Technical
- [ ] Name and folder follow [naming](../standards/naming.md); `python3 Tools/check_assets.py` passes
- [ ] Source file is in `Art-Source/` through Git LFS
- [ ] Within triangle, texture, draw-call and texel budgets for its tier
- [ ] PC and mobile LODs present and checked for popping
- [ ] Scale 1 unit = 1 cm, transforms applied, pivot sensible, no loose or flipped faces
- [ ] Characters: skeleton validated with `Tools/blender/uc_character.py validate`; at most 8 influences (4 mobile)
- [ ] Characters: crouch, sprint, slide, aim and glide poses checked for clipping

## 5. Final state
- [ ] No placeholder mesh, default material, engine mannequin or watermark
- [ ] Tested in the game, not only in the modelling tool (attach a screenshot)
- [ ] Tested on the lowest supported phone, or an owner and date are named

Decision: approve / changes needed. Notes: ____
