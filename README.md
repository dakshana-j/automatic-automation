# lighthouse-tests

Unified end-to-end test suite for **Lighthouse Android & iOS** (Automatic by Breeze).

All test code lives here. The platform repos (`lighthouse-android`, `lighthouse-ios`) are responsible only for building and installing the app.

---

## Repository structure

```
lighthouse-tests/
├── scripts/
│   ├── install-android.sh     # Delegates APK build+install to lighthouse-android
│   └── install-ios.sh         # Delegates IPA build+install to lighthouse-ios
├── tests/
│   ├── config/
│   │   ├── platform.config.ts  # PLATFORM, isAndroid, isIOS
│   │   ├── app.config.ts       # Flavor config, timeouts, portal URLs
│   │   └── visual-config.ts    # Visual regression config
│   ├── data/
│   │   └── chat-prompts.json   # AI chat test prompts
│   ├── hitl/                   # Human-in-the-loop tests
│   ├── locators/
│   │   └── app.locators.ts     # Canonical CSS locators (data-pw / testid)
│   ├── pixel-comparison/
│   │   └── image-comparison.ts # Pixel-diff engine (pixelmatch)
│   ├── sanity/
│   │   ├── helpers/            # Phase helpers (login, chat, data-sources, …)
│   │   └── sanity-flow.spec.ts # Unified 27-phase sanity spec
│   └── utils/
│       ├── driver/
│       │   ├── i-device-manager.ts      # IDeviceManager interface
│       │   ├── android-device-manager.ts
│       │   ├── ios-device-manager.ts    # wrapDriverAsPage() proxy
│       │   └── device-manager.ts        # Platform-aware re-export
│       ├── playwright-helpers/          # Reusable Playwright helpers
│       ├── login/
│       │   └── login-flow.ts            # Unified login (Android + iOS)
│       ├── ai-evaluator.ts
│       ├── ai-chat-validation-helpers.ts
│       ├── element-helpers.ts           # clickElement, fillInput, isVisible, …
│       ├── env-validation.ts            # ENV_VARS map, validateRequiredEnvVars()
│       ├── test-cleanup.ts              # Screenshots, ADB recording, artifacts
│       ├── tool-detector.ts
│       ├── visual-checkpoint.ts         # Platform-agnostic visual diff wrapper
│       └── warning-tracker.ts
├── .env.example               # All env vars documented (copy → tests/.env)
├── jest.config.cjs            # Jest config (iOS runner)
├── package.json
├── playwright.config.ts       # Playwright config (Android runner)
└── tsconfig.json
```

---

## Architecture

```
lighthouse-tests/          ← you are here (all test code)
├── PLATFORM=android  →  Playwright Android API  (AndroidDeviceManager)
└── PLATFORM=ios      →  Appium + WebdriverIO    (IOSDeviceManager)
                          └── wrapDriverAsPage()  ← makes iOS look like Playwright Page

lighthouse-android/        ← app build + install only
└── scripts/build-and-sanity.sh   ← called by install-android.sh

lighthouse-ios/            ← app build + install only
└── fastlane/              ← called by install-ios.sh
```

The `IDeviceManager` interface ensures all helpers are platform-agnostic. Android uses the native Playwright `Page`; iOS wraps a WebdriverIO `Browser` via `wrapDriverAsPage()` so the same helper code runs on both.

---

## Prerequisites

### Common
- Node.js ≥ 18
- pnpm (`npm install -g pnpm`)
- The platform repo cloned **next to** this repo (or set `ANDROID_REPO_PATH` / `IOS_REPO_PATH`):

```
Breeze_repos/
├── lighthouse-tests/   ← this repo
├── lighthouse-android/ ← default ANDROID_REPO_PATH
└── lighthouse-ios/     ← default IOS_REPO_PATH
```

### Android
- Android SDK + ADB on `$PATH`
- A connected Android device or running emulator
- Java 17+ (for Gradle)

### iOS
- macOS with Xcode installed
- Appium v3: `pnpm dlx appium` (started separately, default `127.0.0.1:4723`)
- For simulator: Xcode Simulator runtime matching `SIMULATOR_VERSION`
- For real device: `brew install libimobiledevice ios-deploy`; Xcode team ID (`XCODE_ORG_ID`)
- `ffmpeg` (optional, for screen recording): `brew install ffmpeg`

---

## Setup

```bash
# 1. Install dependencies
pnpm install

# 2. Install Playwright browsers (Android only)
pnpm dlx playwright install

# 3. Copy and fill in environment variables
cp .env.example tests/.env
# Edit tests/.env — at minimum set: PLATFORM, TEST_PHONE_NUMBER, TEST_OTP, AUTO_OTP
```

---

## Build & install the app

These scripts delegate entirely to the platform repos. You only need to run them when you want a fresh build.

```bash
# Android — builds APK via Gradle in lighthouse-android, installs via ADB
pnpm install:android

# iOS — builds .app/.ipa via fastlane in lighthouse-ios, installs on simulator/device
pnpm install:ios
```

---

## Run tests

### Android

```bash
# Run sanity suite (uses existing installed app)
PLATFORM=android pnpm test:sanity

# Run sanity suite with fresh install
FRESH_INSTALL_APP=true PLATFORM=android pnpm test:sanity:android:fresh

# Shorthand
pnpm test:sanity:android
```

### iOS

```bash
# Run sanity suite
PLATFORM=ios pnpm test:sanity:ios

# Run sanity suite with fresh install
FRESH_INSTALL_APP=true pnpm test:sanity:ios:fresh
```

### HITL (Human-in-the-loop) tests

```bash
pnpm test:hitl          # Android
pnpm test:hitl:ios      # iOS
```

---

## Environment variables

All variables are documented in [`.env.example`](.env.example). Create `tests/.env` from that file.

### Required (all platforms)

| Variable | Description | Example |
|---|---|---|
| `PLATFORM` | Target platform | `android` or `ios` |
| `TEST_PHONE_NUMBER` | Login phone (10-digit, no country code) | `9876543210` |
| `TEST_OTP` | OTP for login | `1234` |
| `AUTO_OTP` | Automatic OTP entry | `true` or `false` |

### Core optional

| Variable | Default | Description |
|---|---|---|
| `APP_FLAVOR` | `beta` | `beta`, `prod`, or `local` |
| `FRESH_INSTALL_APP` | `false` | `false`, `true`, or `first` |
| `ANDROID_REPO_PATH` | `../lighthouse-android` | Path to Android repo |
| `IOS_REPO_PATH` | `../lighthouse-ios` | Path to iOS repo |

### Android-specific

| Variable | Description |
|---|---|
| `ADB_HOST` | ADB host for remote emulator |
| `ADB_PORT` | ADB port (default `5037`) |

### iOS-specific

| Variable | Default | Description |
|---|---|---|
| `DEVICE_TYPE` | `simulator` | `simulator` or `real` |
| `SIMULATOR_NAME` | `iPhone 16 Pro` | Simulator name |
| `SIMULATOR_VERSION` | `18.2` | iOS version |
| `SIMULATOR_UDID` | auto-detected | Override simulator UDID |
| `REAL_DEVICE_UDID` | `auto` | Real device UDID |
| `XCODE_ORG_ID` | — | Xcode team ID (real device only) |
| `APPIUM_HOST` | `127.0.0.1` | Appium server host |
| `APPIUM_PORT` | `4723` | Appium server port |

### Data source tests

| Variable | Description |
|---|---|
| `TEST_GOOGLE_ACCOUNT_NAME` | Google account name for OAuth verification |
| `TEST_SHOPIFY_SHOP_NAME` | Shopify store URL |
| `TEST_SHOPIFY_TOTP_SECRET` | Shopify TOTP secret for 2FA |
| `TEST_META_EMAIL` | Facebook email |
| `TEST_META_PASSWORD` | Facebook password |
| `TEST_JUSPAY_ACCOUNT_NAME` | Juspay account display name |
| `TEST_JUSPAY_MERCHANT_ID` | Juspay merchant ID |

### AI / Visual

| Variable | Default | Description |
|---|---|---|
| `GOOGLE_AI_API_KEY` | — | Google AI key for LLM evaluation |
| `UPDATE_BASELINES` | `false` | Capture new visual baselines |

---

## Adding a new test

1. Add or edit a file under `tests/sanity/helpers/` or `tests/`.
2. Import platform-agnostic utilities from `tests/utils/`.
3. Use `isAndroid` / `isIOS` from `tests/config/platform.config.ts` for any platform-specific branch.
4. Run `pnpm type:check` to verify types before pushing.

**Never add test code to `lighthouse-android` or `lighthouse-ios`.** Those repos only build and install the app.

---

## Locators

All element locators live in `tests/locators/app.locators.ts` using `data-pw` / `testid` CSS selectors. These work identically on Android (Playwright WebView) and iOS (Appium WebView). Do not use XPath.

---

## Visual regression

Visual checkpoints use `pixelmatch`. Baselines are stored in `tests/pixel-comparison/baselines/`.

```bash
# Capture new baselines
UPDATE_BASELINES=true PLATFORM=android pnpm test:sanity

# Compare against baselines (default)
PLATFORM=android pnpm test:sanity
```

---

## Troubleshooting

**`lighthouse-android repo not found`**
- Clone `lighthouse-android` next to `lighthouse-tests`, or set `ANDROID_REPO_PATH` in `tests/.env`.

**`lighthouse-ios repo not found`**
- Clone `lighthouse-ios` next to `lighthouse-tests`, or set `IOS_REPO_PATH` in `tests/.env`.

**iOS: `Appium server not reachable`**
- Start Appium: `npx appium` (in a separate terminal), then re-run tests.

**iOS: `Simulator not found`**
- Check `SIMULATOR_NAME` and `SIMULATOR_VERSION` match an installed runtime: `xcrun simctl list devices available`

**Android: `adb: command not found`**
- Add Android SDK platform-tools to `$PATH`: `export PATH=$PATH:$ANDROID_HOME/platform-tools`
