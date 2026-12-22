#!/bin/sh
# Turns environment variables into server arguments, then replaces itself with the server.
# The packaged UniqueCombatServer.sh does not forward SIGTERM, so the binary is started directly.
set -eu
fail() { echo "entrypoint: $1" >&2; exit 64; }
root="${UC_SERVER_ROOT:-/srv/uc}"
case "${PORT:-7777}" in ''|*[!0-9]*) fail "PORT must be a number" ;; esac
case "${UC_MIN_PLAYERS:-2}" in ''|*[!0-9]*) fail "UC_MIN_PLAYERS must be a number" ;; esac
case "${UC_MODE:-solo}" in solo) team=1 ;; duo) team=2 ;; squad) team=4 ;; *) fail "UC_MODE must be solo, duo or squad" ;; esac
# Both values become part of a URL, so only plain characters are allowed.
case "${UC_MATCH_ID:-}" in *[!A-Za-z0-9-]*) fail "UC_MATCH_ID has unexpected characters" ;; esac
case "${UC_MAP:-/Engine/Maps/Entry}" in *[!A-Za-z0-9_/]*) fail "UC_MAP has unexpected characters" ;; esac
url="${UC_MAP:-/Engine/Maps/Entry}?TeamSize=$team?MinPlayers=${UC_MIN_PLAYERS:-2}"
[ -z "${UC_MATCH_ID:-}" ] || url="$url?MatchId=$UC_MATCH_ID"
case "${UC_BUILD_CONFIG:-Development}" in Development) bin=UniqueCombatServer ;; *) bin="UniqueCombatServer-Linux-$UC_BUILD_CONFIG" ;; esac
exe="$root/UniqueCombat/Binaries/Linux/$bin"
[ -f "$exe" ] || fail "server binary not found: $exe"
chmod +x "$exe" 2>/dev/null || true
exec "$exe" UniqueCombat "$url" -log -stdout -nosound -unattended -port="${PORT:-7777}" "$@"
