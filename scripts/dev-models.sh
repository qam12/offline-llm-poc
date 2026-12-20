#!/usr/bin/env bash
# Dev helper: keep manifest models cached on this Mac and push them to the phone over adb,
# so an app uninstall/reinstall doesn't mean re-downloading 0.5–2 GB on the phone.
#
#   scripts/dev-models.sh list                 # manifest models: cached on Mac? installed on phone?
#   scripts/dev-models.sh fetch [id...]        # download to the Mac cache (resumable, SHA-256 checked)
#   scripts/dev-models.sh push  [id...|--all]  # fetch if needed, then copy into the app over adb
#   scripts/dev-models.sh restore              # push every cached model (run after a reinstall)
#
# Default id: qwen2.5-0.5b-q4. Cache: ~/.cache/offline-llm-models (override with MODEL_CACHE).
# Works over USB or wireless adb. Needs the debug build installed (run-as).
set -euo pipefail

PKG=com.offlinellm.poc
DEFAULT_ID=qwen2.5-0.5b-q4
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
MANIFEST="$ROOT/manifest/models.json"
CACHE="${MODEL_CACHE:-$HOME/.cache/offline-llm-models}"
ADB=${ADB:-$(command -v adb || echo "$HOME/Library/Android/sdk/platform-tools/adb")}
mkdir -p "$CACHE"

# Prints "<id> <url> <sha256>" for each manifest model (or just the requested id).
manifest_rows() {
  node -e '
    const m = require(process.argv[1]);
    const want = process.argv[2];
    for (const x of m.models) if (!want || x.id === want) console.log(x.id, x.url, x.sha256.toLowerCase());
  ' "$MANIFEST" "${1:-}"
}

# Sets ROW_ID / ROW_URL / ROW_SHA for a manifest id; exits on unknown ids.
load_row() {
  local row
  row=$(manifest_rows "$1")
  if [ -z "$row" ]; then
    echo "Unknown model id: $1 (see: scripts/dev-models.sh list)" >&2
    exit 1
  fi
  read -r ROW_ID ROW_URL ROW_SHA <<<"$row"
}

file_size() { stat -f%z "$1" 2>/dev/null || stat -c%s "$1"; }

is_cached() { [ -f "$CACHE/$1.gguf" ] && [ -f "$CACHE/$1.sha256ok" ]; }

require_phone() {
  if ! "$ADB" get-state >/dev/null 2>&1; then
    echo "No phone connected over adb (USB or wireless). Check: $ADB devices" >&2
    exit 1
  fi
  if ! "$ADB" shell pm list packages 2>/dev/null | grep -q "package:$PKG\$"; then
    echo "The app ($PKG) isn't installed on the phone. Install the dev build first:" >&2
    echo "  cd android && ./gradlew installDebug --max-workers=3" >&2
    exit 1
  fi
}

phone_size() {
  "$ADB" shell "run-as $PKG stat -c %s files/models/$1.gguf" 2>/dev/null | tr -d '\r' || true
}

fetch_one() {
  local id url sha file
  load_row "$1"
  id=$ROW_ID url=$ROW_URL sha=$ROW_SHA
  file="$CACHE/$id.gguf"
  if is_cached "$id" && [ "$(cat "$CACHE/$id.sha256ok")" = "$sha" ]; then
    echo "✓ $id already cached ($(($(file_size "$file") / 1048576)) MB)"
    return
  fi
  rm -f "$CACHE/$id.sha256ok"
  echo "↓ $id → $file"
  curl -L --fail --retry 3 -C - -o "$file.part" "$url"
  echo "  verifying SHA-256…"
  local got
  got=$(shasum -a 256 "$file.part" | cut -d' ' -f1)
  if [ "$got" != "$sha" ]; then
    rm -f "$file.part"
    echo "✗ $id checksum mismatch (got $got, want $sha); deleted" >&2
    exit 1
  fi
  mv "$file.part" "$file"
  echo "$sha" >"$CACHE/$id.sha256ok"
  echo "✓ $id cached"
}

push_one() {
  load_row "$1"
  local id="$ROW_ID" file="$CACHE/$1.gguf" local_size remote_size tmp="/data/local/tmp/$1.gguf"
  is_cached "$id" || fetch_one "$id"
  local_size=$(file_size "$file")
  remote_size=$(phone_size "$id")
  if [ "$remote_size" = "$local_size" ]; then
    echo "✓ $id already on phone"
    return
  fi
  echo "→ pushing $id ($((local_size / 1048576)) MB)"
  "$ADB" push "$file" "$tmp"
  "$ADB" shell chmod 644 "$tmp"
  "$ADB" shell run-as "$PKG" mkdir -p files/models
  "$ADB" shell "run-as $PKG sh -c 'cat $tmp > files/models/$id.gguf.part && mv files/models/$id.gguf.part files/models/$id.gguf'"
  "$ADB" shell rm -f "$tmp"
  remote_size=$(phone_size "$id")
  if [ "$remote_size" != "$local_size" ]; then
    echo "✗ $id size on phone ($remote_size) doesn't match ($local_size)" >&2
    exit 1
  fi
  echo "✓ $id on phone"
}

cmd=${1:-list}
shift || true

case "$cmd" in
  list)
    on_phone=""
    if "$ADB" get-state >/dev/null 2>&1; then
      on_phone=$("$ADB" shell "run-as $PKG ls files/models" 2>/dev/null | tr -d '\r' || true)
    fi
    printf "%-20s %-8s %-8s\n" "MODEL" "MAC" "PHONE"
    while read -r id _url _sha; do
      mac="-"; phone="-"
      is_cached "$id" && mac="cached"
      echo "$on_phone" | grep -qx "$id.gguf" && phone="yes"
      printf "%-20s %-8s %-8s\n" "$id" "$mac" "$phone"
    done < <(manifest_rows)
    echo "Cache: $CACHE"
    ;;
  fetch)
    [ $# -eq 0 ] && set -- "$DEFAULT_ID"
    for id in "$@"; do fetch_one "$id"; done
    ;;
  push)
    require_phone
    if [ "${1:-}" = "--all" ]; then set -- $(manifest_rows | cut -d' ' -f1); fi
    [ $# -eq 0 ] && set -- "$DEFAULT_ID"
    for id in "$@"; do push_one "$id"; done
    echo "Open the app (or Models → pull down to refresh). First load checks the file once."
    ;;
  restore)
    require_phone
    ids=$(manifest_rows | cut -d' ' -f1)
    pushed=0
    for id in $ids; do
      if is_cached "$id"; then push_one "$id"; pushed=$((pushed + 1)); fi
    done
    if [ "$pushed" -eq 0 ]; then
      echo "Nothing cached yet. Run: scripts/dev-models.sh push $DEFAULT_ID"
    else
      echo "Open the app (or Models → pull down to refresh). First load checks each file once."
    fi
    ;;
  *)
    sed -n '2,12p' "$0"
    exit 1
    ;;
esac
