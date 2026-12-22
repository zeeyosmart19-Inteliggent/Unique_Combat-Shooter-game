# Build Unreal Engine from source

You need this only for **dedicated servers**. To open the project and play, the Epic Games Launcher version is enough: see [first run](../FIRST_RUN.md).

| Needed | Amount |
|---|---|
| Disk | About 250 GB free, SSD |
| Memory | 32 GB recommended. 16-24 GB works slowly; close everything else |
| Time | Several hours the first time, depending on the number of CPU cores |

Not tested here: these scripts have passed a syntax check only.

## 1. Get access

1. Create a GitHub account and an Epic Games account.
2. On the Epic account page open **Apps and accounts** and connect GitHub.
3. Accept the e-mail invitation to the **EpicGames** organisation. Until you do, the engine page shows "404".
4. Check the version in [ADR-0003](../decisions/ADR-0003-engine-version.md).

## 2. Install the tools

**Windows.** Visual Studio 2022 with these workloads: *Game development with C++*, *.NET desktop development*, *Desktop development with C++*. Include the Windows 11 SDK and the MSVC v143 build tools.

**macOS.** The full Xcode from the App Store. The command-line tools alone are not enough. Then:

```bash
sudo xcode-select -s /Applications/Xcode.app
```

**Linux servers from Windows.** Download the cross-compile toolchain that matches the engine from Epic's *Linux Development Requirements* page: for 5.5 that is **v23 (clang 18.1.0)**. The installer sets `LINUX_MULTIARCH_ROOT`. Restart the terminal afterwards.

`UE_SDKS_ROOT` is a different variable. It points to a shared folder of SDKs for many platforms (AutoSDK) and is only useful for a build farm.

**macOS cannot cross-compile Linux servers.** Use a Windows machine, a Linux machine or CI.

Check what is missing:

```bash
bash Tools/setup_dev.sh
```

On Windows run `.\Tools\setup_dev.ps1`.

## 3. Build

```bash
bash Tools/build_engine.sh "$HOME/UnrealEngine" 5.5
```

On Windows: `.\Tools\build_engine.ps1 -Engine D:\UE5 -Linux`.

The script clones the branch, runs Setup and GenerateProjectFiles, and builds `UnrealEditor`, `UnrealGame` and `UnrealServer` in Development. Each step writes to `uc-logs`, and a failed run can be started again.

## 4. Prove the server target works

The script finishes by building `UniqueCombatServer`, this project's smallest server. Then start it uncooked:

```bash
"$UE_ROOT/Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor" "$PWD/Game/UniqueCombat.uproject" /Engine/Maps/Entry -server -log
```

It works when the log shows `IpNetDriver listening on port 7777`. Write the engine commit into ADR-0003.

## Common problems

| Message | Fix |
|---|---|
| Repository not found | Accept the EpicGames invitation; sign in to git with that GitHub account |
| Server targets are not currently supported from this engine distribution | You are using the Launcher version. Set `UE_ROOT` to the source build |
| Compiler out of memory | Fewer parallel jobs: set `MaxParallelActions` in `BuildConfiguration.xml` |
| Linux platform not available | Toolchain missing or the wrong version. Check `LINUX_MULTIARCH_ROOT` |
| Project asks which engine to use | Right-click the `.uproject` and switch to the source build |
