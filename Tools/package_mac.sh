#!/usr/bin/env bash
# Universal macOS package (arm64 + x86_64), signed, notarised and stapled.
# Usage: UE_ROOT=... Tools/package_mac.sh [Development|Shipping] [--notarise]
# --notarise needs UC_MAC_IDENTITY ("Developer ID Application: ...") and UC_NOTARY_PROFILE, made once with:
#   xcrun notarytool store-credentials
set -euo pipefail
CONFIG=Development; NOTARISE=0
for a in "$@"; do case "$a" in Development|Test|Shipping) CONFIG="$a" ;; --notarise) NOTARISE=1 ;; *) echo "unknown option: $a" >&2; exit 2 ;; esac; done
[ "$(uname)" = Darwin ] || { echo "macOS packages need macOS" >&2; exit 1; }
xcodebuild -version >/dev/null 2>&1 || { echo "Install the full Xcode, then: sudo xcode-select -s /Applications/Xcode.app" >&2; exit 1; }
[ -d "${UE_ROOT:-}" ] || { echo "set UE_ROOT" >&2; exit 1; }
if [ "$NOTARISE" = 1 ]; then : "${UC_MAC_IDENTITY:?}" "${UC_NOTARY_PROFILE:?}"; fi
REPO="$(cd "$(dirname "$0")/.." && pwd)"; OUT="$REPO/Build-Output/Mac"
"$UE_ROOT/Engine/Build/BatchFiles/RunUAT.sh" BuildCookRun -project="$REPO/Game/UniqueCombat.uproject" -noP4 -utf8output -unattended \
  -platform=Mac -clientarchitecture=arm64+x64 -clientconfig="$CONFIG" -build -cook -stage -pak -iostore -compressed -package -archive -archivedirectory="$OUT"
APP="$(find "$OUT" -maxdepth 3 -name '*.app' -print -quit)"; [ -n "$APP" ] || { echo "no .app was produced" >&2; exit 1; }
BIN="$APP/Contents/MacOS/$(/usr/libexec/PlistBuddy -c 'Print CFBundleExecutable' "$APP/Contents/Info.plist")"
for a in arm64 x86_64; do lipo "$BIN" -verify_arch "$a" || { echo "missing architecture $a" >&2; exit 1; }; done
if [ "$NOTARISE" = 1 ]; then
  # Inside out: nested code first, the app last. --deep is not reliable for this.
  find "$APP/Contents" -type f \( -name '*.dylib' -o -name '*.so' \) -exec codesign --force --timestamp --options runtime --sign "$UC_MAC_IDENTITY" {} \;
  codesign --force --timestamp --options runtime --entitlements "$REPO/Tools/mac/uc.entitlements" --sign "$UC_MAC_IDENTITY" "$APP"
  codesign --verify --strict --verbose=2 "$APP"
  ZIP="$(mktemp -d)/UniqueCombat.zip"; ditto -c -k --keepParent "$APP" "$ZIP"
  xcrun notarytool submit "$ZIP" --keychain-profile "$UC_NOTARY_PROFILE" --wait
  xcrun stapler staple "$APP"; spctl --assess --type execute --verbose "$APP"
fi
echo "Packaged $APP"
