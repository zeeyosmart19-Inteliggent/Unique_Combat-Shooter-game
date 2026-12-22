#!/usr/bin/env bash
# Checks the tools this project needs on macOS or Linux. Installs nothing. Exit code 1 when something required is missing.
set -uo pipefail
missing=0
row() { printf '%-9s %-18s %s\n' "$1" "$2" "$3"; }
need() { # name, command that prints a version, help
  local out
  if out=$(bash -c "$2" 2>/dev/null | head -1) && [ -n "$out" ]; then row ok "$1" "$out"; else row MISSING "$1" "$3"; missing=$((missing + 1)); fi
}
want() { local out; if out=$(bash -c "$2" 2>/dev/null | head -1) && [ -n "$out" ]; then row ok "$1" "$out"; else row optional "$1" "$3"; fi; }

need git "git --version" "https://git-scm.com"
need git-lfs "git lfs version" "macOS: brew install git-lfs, then git lfs install"
need python3 "python3 --version" "3.9 or newer: https://python.org"
need "node 24+" "node -e 'if (+process.versions.node.split(\".\")[0] >= 24) console.log(process.version)'" "https://nodejs.org"
need dotnet "dotnet --version" "Unreal includes its own copy; install .NET 8 for building the engine from source"
if [ "$(uname)" = Darwin ]; then
  need Xcode "xcodebuild -version" "Install the full Xcode from the App Store, then: sudo xcode-select -s /Applications/Xcode.app"
else
  need clang "clang --version" "Use the toolchain that Setup.sh in the engine downloads"
fi
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Library/Android/sdk}}"; [ -d "$sdk" ] || sdk="$HOME/Android/Sdk"
export sdk
want "Android SDK" 'test -d "$sdk/platform-tools" && echo "$sdk"' "Only for Android builds. See Docs/setup/platform_packaging.md"
want "Android NDK" 'test -d "${NDKROOT:-/nonexistent}" && echo "$NDKROOT" || ls -d "$sdk"/ndk/* | tail -1 | grep .' "Only for Android builds"
want JDK "java -version 2>&1 | grep -i version" "Only for Android builds"
want docker "docker --version" "Only for server images"
if [ -x "${UE_ROOT:-}/Engine/Build/BatchFiles/RunUAT.sh" ]; then row ok "Unreal Engine" "$UE_ROOT"; else row optional "Unreal Engine" "Set UE_ROOT to the engine folder. See Docs/setup/engine_source_build.md"; fi
free=$(df -Pk . | awk 'NR==2 {print int($4 / 1048576)}')
if [ "$free" -ge 300 ]; then row ok "Disk" "${free} GB free"; else row optional "Disk" "${free} GB free; a source build needs about 250 GB"; fi
echo; echo "$missing required item(s) missing"
[ "$missing" -eq 0 ]
