#!/usr/bin/env bash
# Builds Unreal from source on macOS or Linux, then proves it with this project's server target.
# Usage: build_engine.sh <engine folder> [branch]    Clones when the folder does not exist. Logs go to <folder>/uc-logs.
set -euo pipefail
ENGINE="${1:?engine folder}"; BRANCH="${2:-5.5}"
PROJECT="$(cd "$(dirname "$0")/.." && pwd)/Game/UniqueCombat.uproject"
case "$(uname)" in Darwin) HOST=Mac; BUILD=Engine/Build/BatchFiles/Mac/Build.sh; SETUP=Setup.command; GEN=GenerateProjectFiles.command ;;
  Linux) HOST=Linux; BUILD=Engine/Build/BatchFiles/Linux/Build.sh; SETUP=Setup.sh; GEN=GenerateProjectFiles.sh ;; *) echo "Use build_engine.ps1 on Windows" >&2; exit 1 ;; esac
if [ "$HOST" = Mac ] && ! xcodebuild -version >/dev/null 2>&1; then echo "The full Xcode is required (xcode-select points at the command-line tools)" >&2; exit 1; fi
if [ ! -d "$ENGINE" ]; then
  mkdir -p "$(dirname "$ENGINE")"
  free=$(df -Pk "$(dirname "$ENGINE")" | awk 'NR==2 {print int($4 / 1048576)}')
  [ "$free" -ge 250 ] || { echo "Only ${free} GB free; about 250 GB is needed" >&2; exit 1; }
  git clone --branch "$BRANCH" --depth 1 https://github.com/EpicGames/UnrealEngine.git "$ENGINE" || { echo "Clone failed. Link your GitHub and Epic accounts and accept the invitation: Docs/setup/engine_source_build.md" >&2; exit 1; }
fi
cd "$ENGINE"; mkdir -p uc-logs
[ -f "$SETUP" ] || { echo "$ENGINE is not an Unreal source folder" >&2; exit 1; }
step() { local name="$1"; shift; echo "== $name  $(date +%H:%M:%S)"; "$@" >"uc-logs/$name.log" 2>&1 || { echo "FAILED: $name. Last lines:" >&2; tail -30 "uc-logs/$name.log" >&2; exit 1; }; }
step setup bash "./$SETUP"
step projectfiles bash "./$GEN"
step ShaderCompileWorker bash "$BUILD" ShaderCompileWorker "$HOST" Development
step UnrealEditor bash "$BUILD" UnrealEditor "$HOST" Development
step UnrealGame bash "$BUILD" UnrealGame "$HOST" Development
step UnrealServer bash "$BUILD" UnrealServer "$HOST" Development
step UniqueCombatEditor bash "$BUILD" UniqueCombatEditor "$HOST" Development -project="$PROJECT"
step UniqueCombatServer bash "$BUILD" UniqueCombatServer "$HOST" Development -project="$PROJECT"
echo "Done. Add this to your shell profile: export UE_ROOT=\"$(pwd)\""
