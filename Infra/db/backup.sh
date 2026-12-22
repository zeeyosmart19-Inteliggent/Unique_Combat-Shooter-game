#!/bin/sh
# Base backup + WAL archiving setup notes live in Docs/phase09_15/ops.md. This script takes a logical dump for the restore drill.
set -eu
: "${PGHOST:?}" "${PGUSER:?}"; OUT="${1:-uc-$(date -u +%Y%m%dT%H%M%SZ).dump}"
pg_dump --format=custom --no-owner --file "$OUT" uc && echo "wrote $OUT"
