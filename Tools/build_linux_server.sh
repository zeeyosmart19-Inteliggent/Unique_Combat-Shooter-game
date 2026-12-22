#!/usr/bin/env bash
# Usage: build_linux_server.sh <UE_ROOT> <UPROJECT> <OUT>   (needs source-built engine + Linux cross toolchain)
set -euo pipefail
"$1/Engine/Build/BatchFiles/RunUAT.sh" BuildCookRun -project="$2" -noP4 -server -noclient -serverplatform=Linux -serverconfig=Development -build -cook -stage -pak -iostore -compressed -archive -archivedirectory="$3"
