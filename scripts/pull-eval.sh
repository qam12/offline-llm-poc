#!/usr/bin/env bash
# Copy evaluation reports from the phone to eval/results/, then rebuild EVAL.md.
set -euo pipefail
PKG=com.offlinellm.poc
ADB=${ADB:-$(command -v adb || echo "$HOME/Library/Android/sdk/platform-tools/adb")}
cd "$(dirname "$0")/.."
mkdir -p eval/results
for f in $("$ADB" shell run-as "$PKG" ls files/eval 2>/dev/null | tr -d '\r'); do
  "$ADB" exec-out run-as "$PKG" cat "files/eval/$f" > "eval/results/$f"
  echo "pulled $f"
done
node scripts/eval-table.mjs
