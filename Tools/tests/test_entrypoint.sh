#!/usr/bin/env bash
# Runs the container entrypoint and health check against a stand-in server process. No Docker or Unreal needed.
set -euo pipefail
D="$(cd "$(dirname "$0")/../../Backend/docker" && pwd)"; T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT; n=0
ok() { n=$((n + 1)); }; bad() { echo "FAIL: $1" >&2; exit 1; }
mkdir -p "$T/UniqueCombat/Binaries/Linux"; B="$T/UniqueCombat/Binaries/Linux/UniqueCombatServer"
printf '#!/bin/sh\necho "ARGS $*"\n[ -z "${HOLD:-}" ] || { trap "echo got-term; exit 0" TERM; while :; do sleep 0.1; done; }\n' >"$B"
run() { env UC_SERVER_ROOT="$T" "$@" sh "$D/gameserver-entrypoint.sh"; }
out=$(run PORT=9000 UC_MODE=squad UC_MIN_PLAYERS=10 UC_MATCH_ID=ab-12)
[ "$out" = "ARGS UniqueCombat /Engine/Maps/Entry?TeamSize=4?MinPlayers=10?MatchId=ab-12 -log -stdout -nosound -unattended -port=9000" ] && ok || bad "arguments: $out"
for e in PORT=abc UC_MODE=trio UC_MIN_PLAYERS=-1 'UC_MATCH_ID=a?ServerKey=x' 'UC_MAP=/a b' UC_BUILD_CONFIG=Nope; do if run "$e" >/dev/null 2>&1; then bad "accepted $e"; else ok; fi; done
HOLD=1 UC_SERVER_ROOT="$T" sh "$D/gameserver-entrypoint.sh" >"$T/log" & p=$!; sleep 0.5; kill -TERM $p; wait $p && grep -q got-term "$T/log" && ok || bad "SIGTERM did not reach the server"
h() { UC_HEALTH_FILE="$T/h" sh "$D/gameserver-health.sh"; }
h && bad "healthy without a file" || ok
date +%s >"$T/h"; h && ok || bad "fresh file is unhealthy"
echo $(($(date +%s) - 60)) >"$T/h"; h && bad "stale file is healthy" || ok
echo junk >"$T/h"; h && bad "junk is healthy" || ok
echo "entrypoint tests: $n passed"
