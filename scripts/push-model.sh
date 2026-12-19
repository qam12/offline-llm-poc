#!/usr/bin/env bash
# Copy a GGUF from this computer into the app's models folder over USB (no phone download needed).
# Usage: scripts/push-model.sh <file.gguf> <model-id-from-manifest>
#   e.g. scripts/push-model.sh ~/Downloads/qwen2.5-0.5b-instruct-q4_k_m.gguf qwen2.5-0.5b-q4
# Needs the debug build installed (run-as only works for debuggable apps).
# The app verifies the SHA-256 against the manifest the first time it loads the file.
set -euo pipefail
PKG=com.offlinellm.poc
FILE=${1:?path to .gguf}
ID=${2:?model id, e.g. qwen2.5-0.5b-q4}
ADB=${ADB:-$(command -v adb || echo "$HOME/Library/Android/sdk/platform-tools/adb")}
TMP=/data/local/tmp/$ID.gguf

"$ADB" push "$FILE" "$TMP"
"$ADB" shell chmod 644 "$TMP"
"$ADB" shell run-as "$PKG" mkdir -p files/models
"$ADB" shell "run-as $PKG sh -c 'cat $TMP > files/models/$ID.gguf'"
"$ADB" shell rm -f "$TMP"
"$ADB" shell run-as "$PKG" ls -l files/models
echo "Done. In the app: Models → pull down to refresh → Use."
