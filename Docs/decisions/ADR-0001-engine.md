# ADR-0001: Engine — Unreal Engine 5
Status: Accepted
Context: 100-player third-person shooter with premium visuals, dedicated servers, PC + mobile.
Decision: Unreal Engine 5.5+ (source build for dedicated server targets).
Why: Nanite/Lumen/VSM/Niagara/Water/World Partition/PCG for visuals; mature server-authoritative replication, Replication Graph/Iris, Gameplay Ability System; proven battle-royale scale.
Rejected:
- Unity 6 — strong mobile; would need substantial custom 100-player replication and AAA rendering work. Revisit only for a mobile-first spin-off.
- Godot 4 — immature for 100-player AAA-fidelity 3D.
- Browser/WebGL/WebGPU — cannot deliver this scope.
Consequences: large builds, steep C++ learning curve, mobile needs a separate lightweight render path, royalty terms must be re-checked in the current EULA.
