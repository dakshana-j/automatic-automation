#!/bin/bash
# install-android.sh
# Delegates APK build & install to the lighthouse-android repo.
# lighthouse-tests owns test code only; platform repos own app installation.
#
# Usage:
#   bash scripts/install-android.sh
#   ANDROID_REPO_PATH=/path/to/lighthouse-android bash scripts/install-android.sh
#
# Required env (via tests/.env or shell export):
#   APP_FLAVOR   - beta | prod | local  (default: beta)
#
# Optional env:
#   ANDROID_REPO_PATH  - path to lighthouse-android repo (default: ../lighthouse-android)

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
TESTS_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

# ── Load tests/.env if present ───────────────────────────────────────
ENV_FILE="$TESTS_ROOT/tests/.env"
if [[ -f "$ENV_FILE" ]]; then
  # shellcheck disable=SC1090
  set -a; source "$ENV_FILE"; set +a
fi

# ── Resolve lighthouse-android path ─────────────────────────────────
ANDROID_REPO_PATH="${ANDROID_REPO_PATH:-$(cd "$TESTS_ROOT/../lighthouse-android" 2>/dev/null && pwd || echo "")}"

if [[ -z "$ANDROID_REPO_PATH" || ! -d "$ANDROID_REPO_PATH" ]]; then
  echo ""
  echo "❌ lighthouse-android repo not found!"
  echo "   Expected path: ${ANDROID_REPO_PATH:-../lighthouse-android}"
  echo ""
  echo "   Fix options:"
  echo "   1. Clone lighthouse-android next to lighthouse-tests (default)"
  echo "   2. Set ANDROID_REPO_PATH in tests/.env:"
  echo "      ANDROID_REPO_PATH=/absolute/path/to/lighthouse-android"
  echo ""
  exit 1
fi

APP_FLAVOR="${APP_FLAVOR:-beta}"

echo ""
echo "============================================================"
echo "  ANDROID INSTALL"
echo "============================================================"
echo "  Repo:   $ANDROID_REPO_PATH"
echo "  Flavor: $APP_FLAVOR"
echo "============================================================"
echo ""

# ── Delegate to lighthouse-android install script ───────────────────
# lighthouse-android exposes scripts/build-and-sanity.sh which builds and
# installs the APK. We only call the build portion here.
BUILD_SCRIPT="$ANDROID_REPO_PATH/scripts/build-and-sanity.sh"

if [[ ! -f "$BUILD_SCRIPT" ]]; then
  echo "❌ Install script not found in lighthouse-android:"
  echo "   $BUILD_SCRIPT"
  echo ""
  echo "   Ensure lighthouse-android has scripts/build-and-sanity.sh"
  exit 1
fi

# Export APP_FLAVOR so the delegated script picks it up
export APP_FLAVOR

# Run only the build step — not the test step — by delegating to gradle directly
cd "$ANDROID_REPO_PATH"

# ── Map flavor → Gradle task ─────────────────────────────────────────
case "$APP_FLAVOR" in
  beta)  GRADLE_TASK="assembleBetaDebug" ;;
  prod)  GRADLE_TASK="assembleProdRelease" ;;
  local) GRADLE_TASK="assembleLocalDebug" ;;
  *)
    echo "❌ Unknown APP_FLAVOR: $APP_FLAVOR (expected: beta, prod, local)"
    exit 1
    ;;
esac

APK_BASE_DIR="$ANDROID_REPO_PATH/app/build/outputs/apk/$APP_FLAVOR"

echo "🧹 Cleaning previous $APP_FLAVOR APK..."
rm -rf "$APK_BASE_DIR"

echo "🔨 Building APK: ./gradlew $GRADLE_TASK"
echo ""
./gradlew "$GRADLE_TASK" --console=plain

# ── Discover APK ─────────────────────────────────────────────────────
APK_PATH=$(find "$APK_BASE_DIR" -name "*.apk" -type f | head -1)
if [[ -z "$APK_PATH" ]]; then
  echo "❌ No APK found under: $APK_BASE_DIR"
  exit 1
fi
APK_SIZE=$(du -h "$APK_PATH" | cut -f1 | tr -d '[:space:]')
echo ""
echo "✅ APK built: $APK_PATH ($APK_SIZE)"
echo ""

# ── Install via ADB ──────────────────────────────────────────────────
ADB_HOST="${ADB_HOST:-}"
ADB_PORT="${ADB_PORT:-5037}"

if [[ -n "$ADB_HOST" ]]; then
  echo "🔌 Connecting to remote ADB: $ADB_HOST:$ADB_PORT"
  adb connect "$ADB_HOST:$ADB_PORT" || true
fi

echo "📲 Installing APK on device..."
adb install -r "$APK_PATH"

echo ""
echo "✅ Android app installed successfully ($APP_FLAVOR)"
echo ""
