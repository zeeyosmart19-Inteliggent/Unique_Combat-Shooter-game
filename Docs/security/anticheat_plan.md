# Anti-cheat integration plan

Status: **plan only. No anti-cheat SDK is integrated.** Both options need an agreement and an account with the vendor.

| Layer | Plan |
|---|---|
| Server authority | Already in the game: movement, shots, damage, inventory, building, results are server decisions with checks (see [rpc_audit.md](rpc_audit.md)). This is the base; anti-cheat does not replace it. |
| PC client integrity | Easy Anti-Cheat (free through EOS) or BattlEye (commercial). Pick one before closed beta. The dedicated server must verify the client's anti-cheat session before accepting the join ticket. |
| Android | Google Play Integrity API: verdict token is sent at login and checked by the auth service with Google's server; devices failing integrity are limited to practice and custom matches, not banned. |
| iOS | Apple App Attest / DeviceCheck: key attested once, assertions on login. |
| Behaviour | `Services/security/detect.mjs`: statistical checks per MMR bucket feeding a review queue; no automatic ban from one metric. Hard rules (impossible speed, impossible fire rate) are the only automatic flags. |
| Evidence | 10 Hz input and position traces for flagged players, kept 14 days, then deleted. |
| Bans | `BanPipeline`: strikes of 7 days, 30 days, permanent; hardware bans are off by default and need a legal decision. |

What is tested: the detection maths on synthetic data (false positives under 2% of synthetic humans) and the ban pipeline. What cannot be tested here: anything against real cheat software. The false-positive rate on real players is unknown until beta data exists.
