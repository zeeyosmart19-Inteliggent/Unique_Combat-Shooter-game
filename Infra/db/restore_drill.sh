#!/bin/sh
# Restore drill: restore the newest dump into a scratch database, check row counts, drop it. Run monthly; record the time it took in Docs/phase09_15/ops.md.
set -eu
: "${PGHOST:?}" "${PGUSER:?}"; DUMP="${1:?usage: restore_drill.sh <dump>}"; DB="uc_restore_drill"; START=$(date +%s)
dropdb --if-exists "$DB"; createdb "$DB"; pg_restore --no-owner --dbname "$DB" "$DUMP"
ACC=$(psql -At -d "$DB" -c "select count(*) from accounts"); RES=$(psql -At -d "$DB" -c "select count(*) from match_results")
echo "restored: accounts=$ACC match_results=$RES in $(( $(date +%s) - START )) s"; dropdb "$DB"
