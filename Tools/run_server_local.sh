#!/usr/bin/env bash
# Smoke test: server plus 2 headless clients. Passes only when both join, the match leaves the waiting state and the server stops cleanly.
# Usage: run_server_local.sh docker            packaged builds in containers (package_server.sh --client first)
#        run_server_local.sh editor            uncooked, with the editor binary in UE_EDITOR or UE_ROOT
set -euo pipefail
REPO="$(cd "$(dirname "$0")/.." && pwd)"; MODE="${1:-docker}"; WAIT="${UC_SMOKE_SECONDS:-240}"
LOGS="$(mktemp -d)"; echo "logs: $LOGS"
check() { # file
  local joins; joins=$(grep -c 'Join succeeded' "$1" || true)
  [ "$joins" -ge 2 ] && grep -q 'UC match state: Warmup' "$1"
}
wait_for() { local end=$((SECONDS + WAIT)); while [ $SECONDS -lt $end ]; do "$@" && return 0; sleep 3; done; return 1; }
finish() { # passed, server log
  if [ "$1" = 1 ] && grep -q 'UC server stopped cleanly' "$2"; then echo "SMOKE TEST PASSED"; else echo "SMOKE TEST FAILED (joined and started: $1)" >&2; tail -40 "$2" >&2; exit 1; fi
}
case "$MODE" in
docker)
  for d in LinuxServer LinuxClient; do [ -d "$REPO/Build-Output/$d" ] || { echo "missing Build-Output/$d; run Tools/package_server.sh --client" >&2; exit 1; }; done
  DC=(docker compose -f "$REPO/Backend/docker/docker-compose.dev.yml")
  trap '"${DC[@]}" down --volumes >/dev/null 2>&1 || true' EXIT
  "${DC[@]}" up --build --detach
  probe() { "${DC[@]}" logs --no-color server >"$LOGS/server.log" 2>&1; check "$LOGS/server.log"; }
  ok=0; wait_for probe && ok=1
  "${DC[@]}" stop server; "${DC[@]}" logs --no-color >"$LOGS/all.log" 2>&1
  finish "$ok" "$LOGS/all.log" ;;
editor)
  if [ -z "${UE_EDITOR:-}" ]; then
    : "${UE_ROOT:?set UE_ROOT or UE_EDITOR}"
    case "$(uname)" in Darwin) UE_EDITOR="$UE_ROOT/Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor" ;; *) UE_EDITOR="$UE_ROOT/Engine/Binaries/Linux/UnrealEditor" ;; esac
  fi
  [ -x "$UE_EDITOR" ] || { echo "editor not found: $UE_EDITOR" >&2; exit 1; }
  P="$REPO/Game/UniqueCombat.uproject"; PORT="${PORT:-7777}"; pids=()
  trap 'kill "${pids[@]}" 2>/dev/null || true' EXIT
  UC_TELEMETRY_URL="" "$UE_EDITOR" "$P" "/Engine/Maps/Entry?MinPlayers=2" -server -log -stdout -unattended -port="$PORT" >"$LOGS/server.log" 2>&1 & server=$!; pids+=("$server")
  wait_for grep -q 'listening on port' "$LOGS/server.log" || finish 0 "$LOGS/server.log"
  for i in 1 2; do "$UE_EDITOR" "$P" "127.0.0.1:$PORT" -game -nullrhi -nosound -unattended -stdout -log >"$LOGS/client$i.log" 2>&1 & pids+=("$!"); done
  ok=0; wait_for check "$LOGS/server.log" && ok=1
  kill -TERM "$server"; wait "$server" || true
  finish "$ok" "$LOGS/server.log" ;;
*) echo "usage: $0 docker|editor" >&2; exit 2 ;;
esac
