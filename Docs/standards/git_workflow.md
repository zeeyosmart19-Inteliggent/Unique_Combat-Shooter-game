# Git Workflow
- Trunk-based: `main` is always buildable. Short-lived branches (`feat/`, `fix/`), merge within 2-3 days, squash merge.
- Conventional commits: `feat(combat): ...`, `fix(net): ...`.
- Git LFS tracks: .uasset .umap .fbx .wav .png .psd .blend .exr (see .gitattributes).
- Use file locking (`git lfs lock`) for binary assets, or Perforce if the art team is large.
- Never commit: Intermediate/, Saved/, DerivedDataCache/, Binaries/, secrets, .env.
- CI must pass (docs lint, LFS check, later builds/tests) before merge.
