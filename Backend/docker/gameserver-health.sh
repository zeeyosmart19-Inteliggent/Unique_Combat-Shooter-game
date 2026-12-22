#!/bin/sh
# Healthy when the game thread touched the health file in the last 30 seconds. A hung server fails even though its process is alive.
f="${UC_HEALTH_FILE:-/run/uc/health}"
[ -f "$f" ] || exit 1
now=$(date +%s); at=$(cat "$f") || exit 1
case "$at" in ''|*[!0-9]*) exit 1 ;; esac
[ $((now - at)) -le 30 ]
