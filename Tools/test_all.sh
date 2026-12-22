#!/usr/bin/env bash
# Every check that runs without Unreal. Set BLENDER to also test the character tools.
set -uo pipefail
cd "$(dirname "$0")/.."; failed=()
t() { local name="$1"; shift; local out; if out=$("$@" 2>&1); then printf 'ok    %-22s %s\n' "$name" "$(printf '%s' "$out" | grep -v '^$' | tail -1)"; else printf 'FAIL  %s\n%s\n' "$name" "$out"; failed+=("$name"); fi; }
t docs python3 Tools/lint_docs.py
t "product requirements" python3 Tools/check_prd.py
t "generated telemetry" python3 Tools/gen_telemetry.py --check
t "generated commands" python3 Tools/gen_commands.py --check
t assets python3 Tools/check_assets.py
t "source structure" python3 Tools/check_source.py
t "rpc audit" python3 Tools/check_rpc.py
t "localisation" python3 Tools/loc_check.py
t "game rules" sh Tools/rules_tests/run.sh
t "browser game" node Tools/test_play.mjs
t "online server" node Tools/test_net.mjs
t "world generator" python3 Tools/world/test_world.py
t "weapon data" python3 Tools/weapons/weapons.py --check
t "art data" python3 Tools/art/art_data.py --check
t "art limits" python3 Tools/art/test_art.py
t "repository tools" python3 Tools/tests/test_tools.py
t "server entrypoint" bash Tools/tests/test_entrypoint.sh
t "shell syntax" bash -c 'for f in Tools/*.sh Tools/tests/*.sh; do bash -n "$f" || exit 1; done; echo "all scripts parse"'
t backend bash -c 'cd Backend && npm test 2>&1 | grep -E "^(✖|ℹ (pass|fail))"; exit ${PIPESTATUS[0]}'
t services bash -c 'cd Services && npm test 2>&1 | grep -E "^(✖|ℹ (pass|fail))"; exit ${PIPESTATUS[0]}'
t "generated api client" bash -c 'cd Services && cp ../Game/Source/UniqueCombat/Online/Generated/UCApiTypes.h /tmp/uc_api_before.h && node tools/gen_ue_client.mjs >/dev/null && cmp -s /tmp/uc_api_before.h ../Game/Source/UniqueCombat/Online/Generated/UCApiTypes.h && echo "client matches openapi.json"'
if [ -n "${BLENDER:-}" ]; then t "character tools" bash -c '"$BLENDER" -b --python-exit-code 1 -P Tools/blender/test_uc_character.py 2>&1 | grep -E "passed|Error|assert"; exit ${PIPESTATUS[0]}'; else echo "skip  character tools        set BLENDER to the Blender program"; fi
echo; if [ ${#failed[@]} -eq 0 ]; then echo "all checks passed (Unreal code is not compiled by this script)"; else echo "${#failed[@]} failed"; exit 1; fi
