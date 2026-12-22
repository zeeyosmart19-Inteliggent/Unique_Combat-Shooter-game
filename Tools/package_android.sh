#!/usr/bin/env bash
# Android package: arm64, Vulkan, ASTC, app bundle (AAB).
# Usage: UE_ROOT=... ANDROID_HOME=... NDKROOT=... JAVA_HOME=... Tools/package_android.sh [Development|Shipping]
# Shipping also needs UC_KEYSTORE, UC_KEY_ALIAS, UC_KEYSTORE_PASSWORD and UC_KEY_PASSWORD. The key never enters the repository.
set -euo pipefail
CONFIG="${1:-Development}"; case "$CONFIG" in Development|Test|Shipping) ;; *) echo "bad configuration: $CONFIG" >&2; exit 2 ;; esac
REPO="$(cd "$(dirname "$0")/.." && pwd)"; OUT="$REPO/Build-Output/Android"
for v in UE_ROOT ANDROID_HOME NDKROOT JAVA_HOME; do [ -d "${!v:-}" ] || { echo "$v is not set to a folder. See Docs/setup/platform_packaging.md" >&2; exit 1; }; done
EXTRA=()
if [ "$CONFIG" = Shipping ]; then
  for v in UC_KEYSTORE UC_KEY_ALIAS UC_KEYSTORE_PASSWORD UC_KEY_PASSWORD; do [ -n "${!v:-}" ] || { echo "$v is required for Shipping" >&2; exit 1; }; done
  [ -f "$UC_KEYSTORE" ] || { echo "keystore not found" >&2; exit 1; }
  # Unreal reads the key from Game/Build/Android and the names from the ini. Both are temporary: user-level config outside the repository, removed on exit.
  case "$(uname)" in Darwin) CFG="$HOME/Library/Application Support/Epic/Unreal Engine/Engine/Config" ;; *) CFG="$HOME/.config/Epic/Unreal Engine/Engine/Config" ;; esac
  mkdir -p "$REPO/Game/Build/Android" "$CFG"; INI="$CFG/UserEngine.ini"; KEY="$REPO/Game/Build/Android/uc-release.keystore"
  [ ! -e "$INI" ] || { echo "$INI already exists; move it away first so this script cannot overwrite it" >&2; exit 1; }
  trap 'rm -f "$INI" "$KEY"' EXIT
  umask 077; cp "$UC_KEYSTORE" "$KEY"
  printf '[/Script/AndroidRuntimeSettings.AndroidRuntimeSettings]\nKeyStore=uc-release.keystore\nKeyAlias=%s\nKeyStorePassword=%s\nKeyPassword=%s\n' "$UC_KEY_ALIAS" "$UC_KEYSTORE_PASSWORD" "$UC_KEY_PASSWORD" >"$INI"
  EXTRA=(-distribution -nodebuginfo)
fi
"$UE_ROOT/Engine/Build/BatchFiles/RunUAT.sh" BuildCookRun -project="$REPO/Game/UniqueCombat.uproject" -noP4 -utf8output -unattended \
  -platform=Android -cookflavor=ASTC -clientconfig="$CONFIG" -build -cook -stage -pak -iostore -compressed -package -archive -archivedirectory="$OUT" ${EXTRA[@]+"${EXTRA[@]}"}
if [ "$CONFIG" = Shipping ]; then find "$OUT" -name '*.aab' | grep -q . || { echo "no .aab was produced" >&2; exit 1; }; fi
echo "Packaged to $OUT"
