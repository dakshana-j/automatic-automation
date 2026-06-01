#!/bin/bash
# install-ios.sh
# Build and install the iOS Lighthouse app from the lighthouse-ios repo.
# lighthouse-tests owns test code only; platform repos own the Xcode project.
#
# Simulator flow  — builds a .app with xcodebuild and installs it via xcrun simctl.
# Real-device flow — builds an IPA, then installs it via ideviceinstaller.
#
# Usage:
#   bash scripts/install-ios.sh
#   IOS_REPO_PATH=/path/to/lighthouse-ios bash scripts/install-ios.sh
#
# Required env (via tests/.env or shell export):
#   APP_FLAVOR   - beta | prod | local  (default: beta)
#   DEVICE_TYPE  - real | simulator     (default: simulator)
#
# Optional env:
#   IOS_REPO_PATH       - path to lighthouse-ios repo   (default: ../lighthouse-ios)
#   REAL_DEVICE_UDID    - UDID for real device (or "auto")
#   SIMULATOR_NAME      - Simulator name   (default: iPhone 16 Pro)
#   SIMULATOR_VERSION   - iOS version      (default: 18.2)
#   SIMULATOR_UDID      - Simulator UDID   (auto-detected if not set)
#   XCODE_ORG_ID        - Xcode team ID   (required for real-device build)
#   SKIP_BUILD          - true → reuse existing build artefacts
#   REUSE_IPA           - false → force rebuild even if recent IPA exists

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
TESTS_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

# ── Load tests/.env if present ───────────────────────────────────────
ENV_FILE="$TESTS_ROOT/tests/.env"
if [[ -f "$ENV_FILE" ]]; then
  # shellcheck disable=SC1090
  set -a; source "$ENV_FILE"; set +a
fi

# ── Resolve lighthouse-ios path ──────────────────────────────────────
IOS_REPO_PATH="${IOS_REPO_PATH:-$(cd "$TESTS_ROOT/../lighthouse-ios" 2>/dev/null && pwd || echo "")}"

if [[ -z "$IOS_REPO_PATH" || ! -d "$IOS_REPO_PATH" ]]; then
  echo ""
  echo "❌ lighthouse-ios repo not found!"
  echo "   Expected path: ${IOS_REPO_PATH:-../lighthouse-ios}"
  echo ""
  echo "   Fix options:"
  echo "   1. Clone lighthouse-ios next to lighthouse-tests (default)"
  echo "   2. Set IOS_REPO_PATH in tests/.env:"
  echo "      IOS_REPO_PATH=/absolute/path/to/lighthouse-ios"
  echo ""
  exit 1
fi

APP_FLAVOR="${APP_FLAVOR:-beta}"
DEVICE_TYPE="${DEVICE_TYPE:-simulator}"
SIMULATOR_NAME="${SIMULATOR_NAME:-iPhone 16 Pro}"
SIMULATOR_VERSION="${SIMULATOR_VERSION:-18.2}"

echo ""
echo "============================================================"
echo "  iOS INSTALL"
echo "============================================================"
echo "  Repo:        $IOS_REPO_PATH"
echo "  Flavor:      $APP_FLAVOR"
echo "  Device Type: $DEVICE_TYPE"
echo "============================================================"
echo ""

# ── Check Xcode tools ────────────────────────────────────────────────
if ! command -v xcrun &>/dev/null; then
  echo "❌ Xcode command-line tools not found. Install with:"
  echo "   xcode-select --install"
  exit 1
fi

# ── Real device: use the ported AppInstaller via Node ───────────────
if [[ "$DEVICE_TYPE" == "real" ]]; then
  echo "📲 Real device install — using AppInstaller (lighthouse-tests)..."
  echo ""

  # Auto-detect UDID if needed
  UDID="${REAL_DEVICE_UDID:-auto}"
  if [[ "$UDID" == "auto" || -z "$UDID" ]]; then
    if ! command -v idevice_id &>/dev/null; then
      echo "❌ libimobiledevice not installed. Install with: brew install libimobiledevice"
      exit 1
    fi
    UDID=$(idevice_id -l 2>/dev/null | head -1)
    if [[ -z "$UDID" ]]; then
      echo "❌ No iOS device connected! Connect via USB and trust this computer."
      exit 1
    fi
    echo "📱 Auto-detected device UDID: $UDID"
  fi

  if [[ -z "$XCODE_ORG_ID" ]]; then
    echo "❌ XCODE_ORG_ID is required for real-device builds."
    echo "   Add it to tests/.env: XCODE_ORG_ID=<your 10-char Apple Team ID>"
    exit 1
  fi

  # Run AppInstaller via tsx (handles TypeScript directly — no compile step needed)
  npx tsx --tsconfig "$TESTS_ROOT/tsconfig.json" - <<EOF
import { AppInstaller } from '$TESTS_ROOT/tests/utils/driver/ios-app-installer.ts';

const installer = new AppInstaller('$IOS_REPO_PATH');
const result = await installer.buildAndInstall(
  '$APP_FLAVOR',
  '$UDID',
  '$XCODE_ORG_ID',
  { freshInstall: true, skipIfInstalled: false }
);

if (!result.success) {
  console.error('\\n❌ Install failed:', result.message);
  process.exit(1);
}
console.log('\\n✅ iOS app installed on real device ($APP_FLAVOR)');
EOF

  exit 0
fi

# ── Simulator: build via ios-xcode-builder.cjs, install via xcrun ───
echo "🔨 Simulator build — using ios-xcode-builder.cjs..."
echo ""

# Find the .xcodeproj
XCODEPROJ=$(find "$IOS_REPO_PATH" -maxdepth 2 -name "*.xcodeproj" -type d | head -1)
if [[ -z "$XCODEPROJ" ]]; then
  echo "❌ No .xcodeproj found in: $IOS_REPO_PATH"
  exit 1
fi
echo "   Project: $XCODEPROJ"

# Call the CJS builder to get the .app path
APP_PATH=$(node -e "
const { buildApp } = require('$SCRIPT_DIR/ios-xcode-builder.cjs');
buildApp('$XCODEPROJ', '$APP_FLAVOR')
  .then(r => { process.stdout.write(r.appPath); })
  .catch(e => { console.error(e.message); process.exit(1); });
")

if [[ -z "$APP_PATH" || ! -d "$APP_PATH" ]]; then
  echo "❌ Build failed — no .app found"
  exit 1
fi
echo "✅ App bundle: $APP_PATH"
echo ""

# ── Resolve simulator UDID ──────────────────────────────────────────
SIM_UDID="${SIMULATOR_UDID:-}"
if [[ -z "$SIM_UDID" ]]; then
  echo "🔍 Looking up simulator: $SIMULATOR_NAME ($SIMULATOR_VERSION)..."
  SIM_UDID=$(xcrun simctl list devices available -j \
    | python3 -c "
import json,sys
data=json.load(sys.stdin)
for runtime,devices in data['devices'].items():
  if '$SIMULATOR_VERSION' in runtime:
    for d in devices:
      if d['name']=='$SIMULATOR_NAME' and d['isAvailable']:
        print(d['udid']); exit()
" 2>/dev/null || echo "")
fi

if [[ -z "$SIM_UDID" ]]; then
  echo "❌ Simulator '$SIMULATOR_NAME ($SIMULATOR_VERSION)' not found!"
  echo "   Available simulators:"
  xcrun simctl list devices available | grep "iPhone"
  exit 1
fi
echo "📱 Simulator UDID: $SIM_UDID"

# ── Boot simulator if needed ────────────────────────────────────────
SIM_STATE=$(xcrun simctl list devices -j | python3 -c "
import json,sys
data=json.load(sys.stdin)
for rt,devs in data['devices'].items():
  for d in devs:
    if d['udid']=='$SIM_UDID':
      print(d['state']); exit()
" 2>/dev/null || echo "Shutdown")

if [[ "$SIM_STATE" != "Booted" ]]; then
  echo "🚀 Booting simulator..."
  xcrun simctl boot "$SIM_UDID"
  sleep 5
fi

# ── Install .app on simulator ───────────────────────────────────────
echo "📲 Installing app on simulator..."
xcrun simctl install "$SIM_UDID" "$APP_PATH"

echo ""
echo "✅ iOS app installed on simulator ($APP_FLAVOR)"
echo ""
