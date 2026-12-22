# Release pipeline

Status: CI exists for the parts that run here (`.github/workflows/ci.yml`). **No packaged build, signing or store upload has ever been done.**

1. Pull request: rules tests, backend tests, structure and RPC audit, docs and localisation checks (all in `Tools/test_all.sh`).
2. Merge to main: build the dedicated server and the clients in Unreal (needs build machines with Unreal, Android SDK/NDK, Xcode on a Mac), run engine automation tests.
3. Release candidate: cook, package, sign. **Signing keys, keystores and store credentials live only in the CI secret store; they are never committed.** A keystore for Android and certificates for Apple must be created by the studio's account owner.
4. Upload to internal tracks (Steam beta branch, Play internal testing, TestFlight), staged rollout 1% then 10% then 50% then 100%, with the kill switches in `Services/ops/flags.mjs` ready.
5. Rollback: the previous build stays live in each store; matchmaking can refuse an old version through `queue.version`; flags turn off a mode or the shop in seconds without a build.
6. Symbols uploaded for crash reports; crash tool choice (Sentry or the store consoles) is open.

Versioning: `major.minor.patch+build`; the client sends its version at login and the matchmaker refuses versions below the minimum (`version_mismatch`).
