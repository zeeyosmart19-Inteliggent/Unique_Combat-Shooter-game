#!/usr/bin/env bash
# Cook and package the Linux dedicated server. Run on Linux, or on Windows in Git Bash with the cross toolchain. Not possible on macOS.
# Usage: UE_ROOT=/path/to/UnrealEngine Tools/package_server.sh [Development|Test|Shipping] [--client] [--image]
#   --client  also package a Linux client for smoke tests      --image  also build the container image
set -euo pipefail
CONFIG=Development; CLIENT=0; IMAGE=0
for a in "$@"; do case "$a" in Development|Test|Shipping) CONFIG="$a" ;; --client) CLIENT=1 ;; --image) IMAGE=1 ;; *) echo "unknown option: $a" >&2; exit 2 ;; esac; done
REPO="$(cd "$(dirname "$0")/.." && pwd)"; OUT="$REPO/Build-Output"
[ "$(uname)" != Darwin ] || { echo "macOS cannot build Linux servers. Use Linux, Windows or CI (Docs/ci.md)." >&2; exit 1; }
: "${UE_ROOT:?set UE_ROOT to a source-built engine}"
UAT="$UE_ROOT/Engine/Build/BatchFiles/RunUAT.sh"; [ "$(uname)" = Linux ] || UAT="$UE_ROOT/Engine/Build/BatchFiles/RunUAT.bat"
[ -f "$UAT" ] || { echo "RunUAT not found at $UAT" >&2; exit 1; }
[ ! -f "$UE_ROOT/Engine/Build/InstalledBuild.txt" ] || { echo "This is a Launcher engine; server targets need a source build." >&2; exit 1; }
COMMON=(-project="$REPO/Game/UniqueCombat.uproject" -noP4 -utf8output -unattended -build -cook -stage -pak -iostore -compressed -archive -archivedirectory="$OUT")
"$UAT" BuildCookRun "${COMMON[@]}" -server -noclient -serverplatform=Linux -serverconfig="$CONFIG"
if [ "$CLIENT" = 1 ]; then "$UAT" BuildCookRun "${COMMON[@]}" -client -platform=Linux -clientconfig="$CONFIG"; fi
[ -d "$OUT/LinuxServer" ] || { echo "Expected $OUT/LinuxServer after packaging" >&2; exit 1; }
if [ "$IMAGE" = 1 ]; then docker build -f "$REPO/Backend/docker/GameServer.Dockerfile" --build-arg CONFIG="$CONFIG" -t "unique-combat-server:${UC_TAG:-latest}" "$REPO"; fi
echo "Packaged to $OUT"
