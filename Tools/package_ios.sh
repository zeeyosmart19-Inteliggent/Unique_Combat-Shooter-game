#!/usr/bin/env bash
# iOS package. macOS with full Xcode only, and a signing identity in the keychain.
# Usage: UE_ROOT=... UC_APPLE_TEAM=ABCDE12345 Tools/package_ios.sh [Development|Shipping]
set -euo pipefail
CONFIG="${1:-Development}"; case "$CONFIG" in Development|Test|Shipping) ;; *) echo "bad configuration: $CONFIG" >&2; exit 2 ;; esac
[ "$(uname)" = Darwin ] || { echo "iOS builds need macOS" >&2; exit 1; }
xcodebuild -version >/dev/null 2>&1 || { echo "Install the full Xcode, then: sudo xcode-select -s /Applications/Xcode.app" >&2; exit 1; }
REPO="$(cd "$(dirname "$0")/.." && pwd)"; OUT="$REPO/Build-Output/IOS"
[ -d "${UE_ROOT:-}" ] || { echo "set UE_ROOT" >&2; exit 1; }
[[ "${UC_APPLE_TEAM:-}" =~ ^[A-Z0-9]{10}$ ]] || { echo "set UC_APPLE_TEAM to the 10-character team ID" >&2; exit 1; }
EXTRA=(); [ "$CONFIG" != Shipping ] || EXTRA=(-distribution)
"$UE_ROOT/Engine/Build/BatchFiles/RunUAT.sh" BuildCookRun -project="$REPO/Game/UniqueCombat.uproject" -noP4 -utf8output -unattended \
  -platform=IOS -clientconfig="$CONFIG" -build -cook -stage -pak -iostore -compressed -package -archive -archivedirectory="$OUT" \
  "-ini:Engine:[/Script/MacTargetPlatform.XcodeProjectSettings]:ModernSigningTeam=$UC_APPLE_TEAM" ${EXTRA[@]+"${EXTRA[@]}"}
echo "Packaged to $OUT. Upload with Xcode Organizer or Transporter."
