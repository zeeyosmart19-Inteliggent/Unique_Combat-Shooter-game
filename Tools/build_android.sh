#!/usr/bin/env bash
set -euo pipefail
"$1/Engine/Build/BatchFiles/RunUAT.sh" BuildCookRun -project="$2" -noP4 -platform=Android -cookflavor=ASTC -clientconfig=Development -build -cook -stage -pak -archive -archivedirectory="$3"
