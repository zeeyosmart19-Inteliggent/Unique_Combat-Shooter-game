#!/usr/bin/env bash
# Usage: upload_symbols.sh <folder with .debug/.sym/.pdb/.dSYM/.so files>
# Needs sentry-cli and SENTRY_AUTH_TOKEN, SENTRY_ORG, SENTRY_PROJECT in the environment (CI secrets, never committed).
set -euo pipefail
DIR="${1:?folder with symbols}"
[ -d "$DIR" ] || { echo "not a folder: $DIR" >&2; exit 1; }
for v in SENTRY_AUTH_TOKEN SENTRY_ORG SENTRY_PROJECT; do [ -n "${!v:-}" ] || { echo "$v is not set" >&2; exit 1; }; done
command -v sentry-cli >/dev/null || { echo "sentry-cli not found: https://docs.sentry.io/cli/installation/" >&2; exit 1; }
sentry-cli debug-files upload --include-sources --wait "$DIR"
