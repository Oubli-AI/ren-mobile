#!/usr/bin/env bash
# Install Oubli dev builds in place with `adb install -r` (Android's shell installer is exempt from restricted settings on updates).
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VARIANT="release"
APK_PATH=""
SERIAL=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --debug) VARIANT="debug"; shift ;;
    --release) VARIANT="release"; shift ;;
    --apk) APK_PATH="${2:?missing path}"; shift 2 ;;
    --serial|-s) SERIAL="${2:?missing serial}"; shift 2 ;;
    *) echo "Usage: scripts/dev-install.sh [--debug|--release] [--apk <path>] [--serial <device>]" >&2; exit 1 ;;
  esac
done

if [[ -z "$APK_PATH" ]]; then
  if [[ "$VARIANT" == "debug" ]]; then
    TASK="assembleDebug"
  else
    TASK="assembleRelease"
  fi
  (cd "$ROOT_DIR/android" && ./gradlew --no-daemon "$TASK")
  APK_PATH="$ROOT_DIR/android/app/build/outputs/apk/$VARIANT/app-$VARIANT.apk"
fi

ADB_ARGS=()
if [[ -n "$SERIAL" ]]; then
  ADB_ARGS+=(-s "$SERIAL")
fi

adb "${ADB_ARGS[@]}" install -r "$APK_PATH"
