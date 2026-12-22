#!/bin/sh
set -e
cd "$(dirname "$0")/../.."
OUT="$(mktemp -d)"; trap 'rm -rf "$OUT"' EXIT
"${CXX:-c++}" -std=c++17 -Wall -Wextra -Wno-missing-field-initializers -Werror -O1 -fsanitize=address,undefined -IGame/Source/UniqueCombat Tools/rules_tests/main.cpp -o "$OUT/t"
"$OUT/t"
