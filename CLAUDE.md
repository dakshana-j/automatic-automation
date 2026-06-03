# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

**lighthouse-tests** is a unified end-to-end test suite for Lighthouse Android & iOS (Automatic by Breeze). The repository contains **all test code only**—the platform apps are built and installed by separate `lighthouse-android` and `lighthouse-ios` repositories.

The key architecture innovation: a platform-agnostic `IDeviceManager` interface allows the same helper code to run on both Android (Playwright WebView) and iOS (Appium + WebdriverIO wrapped as a Playwright Page).

## Package Manager & Build System

- **Package Manager**: `pnpm` (enforced in package.json via npm engine check)
- **Node.js Requirement**: ≥18.0.0
- **Test Runners**:
  - Android: Playwright (`playwright.config.ts`)
  - iOS: Jest + Playwright test runner (`jest.config.cjs`)
  - iOS HITL: Direct Node.js execution via `tsx`
- **Type Checking**: TypeScript (`tsconfig.json`, target ES2022)
- **Linting**: ESLint with Prettier
- **Mobile Automation**:
  - Android: Playwright Android API (built-in)
  - iOS: Appium v3 + WebdriverIO (via `remote()` from `webdriverio` package)

## Common Commands

### Install & Setup

```bash
# Install all dependencies
pnpm install

# Install Playwright browsers (required for Android)
pnpm dlx playwright install

# Copy environment template and fill in required vars
cp .env.example tests/.env
```

### Build & Install App

These scripts delegate entirely to the platform repos (`lighthouse-android`, `lighthouse-ios`):

```bash
# Build APK via Gradle + install via ADB
pnpm install:android

# Build .app/.ipa via fastlane + install on simulator/device
pnpm install:ios
```

### Run Tests

```bash
# Sanity suite (Android)
pnpm test:sanity:android

# Sanity suite (iOS)
pnpm test:sanity:ios

# Sanity with fresh install
FRESH_INSTALL_APP=true pnpm test:sanity:android

# GCP sanity variant
pnpm test:sanity:gcp:android

# Chips & data sources variant
pnpm test:sanity:chips:android

# E2E tests
pnpm test:e2e:android
pnpm test:e2e:ios

# Human-in-the-loop (HITL) tests
pnpm test:hitl          # Android (Playwright)
pnpm test:hitl:ios      # iOS (Jest + tsx)
```

### Run a Single Test

```bash
# Android — specify the spec file
PLATFORM=android npx playwright test tests/sanity/sanity-flow.spec.ts

# iOS — use Jest
PLATFORM=ios npx jest tests/sanity/sanity-flow.spec.ts
```

### Code Quality

```bash
# Type check
pnpm type:check

# Check formatting
pnpm format:check

# Fix formatting
pnpm format:fix

# Fix linting issues
pnpm lint:fix
```

### Capturing & Comparing Visual Baselines

```bash
# Capture new baselines (stores in tests/pixel-comparison/baselines/)
UPDATE_BASELINES=true PLATFORM=android pnpm test:sanity

# Compare against baselines (default behavior)
PLATFORM=android pnpm test:sanity
```

## High-Level Architecture

### Platform-Agnostic Interface Pattern

The codebase uses **`IDeviceManager`** as the core abstraction:

- **`IDeviceManager`** (`tests/utils/driver/i-device-manager.ts`): Interface with methods like `connect()`, `launchApp()`, `getPage()`, `close()`, etc.
- **`AndroidDeviceManager`** (`tests/utils/driver/android-device-manager.ts`): Uses Playwright's built-in Android API; returns a native Playwright `Page`.
- **`IOSDeviceManager`** (`tests/utils/driver/ios-device-manager.ts`): Uses Appium + WebdriverIO; wraps the driver as a Playwright-compatible `Page` via `wrapDriverAsPage()`.
- **`device-manager.ts`**: Platform-aware singleton that imports the correct manager based on `PLATFORM` env var.

All test helpers (`clickElement()`, `fillInput()`, etc.) and sanity/e2e specs work with the abstract `Page` type. This allows a single helper to drive both platforms without platform-specific branching.

### Configuration Layering

**`tests/config/`** organizes platform and app configuration:

- **`platform.config.ts`**: Reads `PLATFORM` env var; exports `isAndroid` / `isIOS` boolean flags for rare platform-specific code paths.
- **`app.config.ts`**: Merges Android + iOS app flavor configs. Based on `PLATFORM` + `APP_FLAVOR` env vars, resolves correct package names, bundle IDs, APK/app paths, timeouts, and portal URLs.
  - Flavors: `beta`, `prod`, `local` (each with Android and iOS variants).
  - `APP_FLAVOR` is required; validated on load.
- **`visual-config.ts`**: Visual regression settings (baseline paths, diff thresholds, pixelmatch config).
- **`test.config.ts`**: iOS-specific test environment config (Appium host/port, simulator details).

### Test Structure

```
tests/
├── sanity/           # Main unified sanity suite (27 phases)
│   ├── helpers/      # Platform-agnostic helper functions (login, chat, merchant-shop, etc.)
│   └── *.spec.ts     # Spec files (sanity-flow, gcp-sanity-flow, chips-and-sources, etc.)
├── e2e/              # End-to-end test flows
│   └── helpers/
├── hitl/             # Human-in-the-loop tests (AI evaluation, chat prompts)
├── bridge/           # iOS bridge functionality tests (base64 download, clipboard)
├── chat-actionable/  # Chat action verification tests
├── utils/
│   ├── driver/       # Device manager implementations
│   ├── login/        # Unified login flow (works on both platforms)
│   ├── playwright-helpers/  # Reusable Playwright utilities
│   ├── element-helpers.ts   # clickElement, fillInput, isVisible, etc.
│   ├── visual-checkpoint.ts # Platform-agnostic visual diff wrapper
│   ├── ai-evaluator.ts      # Google AI integration for LLM chat eval
│   ├── ai-chat-validation-helpers.ts  # LLM-assisted response validation
│   ├── test-cleanup.ts      # Screenshots, ADB recording, artifact management
│   └── env-validation.ts    # Environment variable validation
├── locators/
│   └── app.locators.ts      # Canonical CSS selectors (data-pw / testid)
├── pixel-comparison/
│   ├── image-comparison.ts  # Pixelmatch engine
│   └── baselines/           # Baseline images for visual regression
├── data/
│   └── chat-prompts.json    # Test data for AI chat validation
└── config/          # Configuration (platform, app, visual, test)
```

### Device Connection Flow

1. **Test initializes** (`test.beforeAll()`) → calls `deviceManager.connect()`
2. **`AndroidDeviceManager.connect()`**: Searches via ADB, selects first device, sets timeout, optionally sets up ADB reverse proxy (for local flavor).
3. **`IOSDeviceManager.connect()`**: Starts Appium server (if needed), connects via WebdriverIO, waits for app availability.
4. **`launchApp(freshInstall?)`**: Uninstalls (if `freshInstall=true`), installs APK/app, launches activity/bundle.
5. **`getPage()`**: Returns the WebView Page (native for Android, wrapped for iOS).
6. **Helpers use `page`**: All sanity helpers receive `page: Page` and call standard Playwright APIs.

### Sanity Test Phases (27 total)

The main sanity suite (`sanity-flow.spec.ts`) orchestrates 27 sequential phases, including:

1. **Login**: Phone number, OTP (auto-filled or manual)
2. **Home Screen**: Validate dashboard, cards, UI elements
3. **Demo Mode**: Toggle demo mode, validate UI changes
4. **Chat**: Enter chat mode, validate suggestion chips, test LLM response via Google AI
5. **Data Sources**: Connect Google, Shopify, Meta, Juspay; validate prompts
6. **Theme & Settings**: Validate theme switching, settings menu
7. **Logout**: Clean disconnect and teardown

Each phase has a dedicated helper function in `tests/sanity/helpers/`.

### Key Helper Patterns

**Element Interaction** (`element-helpers.ts`):
- `clickElement(page, selector, index?)`: Uses Playwright locator API for Android, falls back to WebdriverIO for iOS.
- `fillInput(page, selector, value)`: Clear + setValue or type.
- `isVisible(page, selector)`: Check visibility.
- `waitForSelector(page, selector, timeout?)`: Wait for element.
- `logStep(step, emoji?)`: Console logging with emoji.

**Login** (`utils/login/login-flow.ts`):
- Single `runLoginFlow(page, phoneNumber, otp)` works on both Android and iOS.
- Auto-fills OTP via ADB (Android) or Appium (iOS) if `AUTO_OTP=true`.

**Visual Checkpoints** (`visual-checkpoint.ts`):
- `visualCheckpoint(page, name)`: Captures screenshot, compares against baseline using pixelmatch.
- Baselines stored in `tests/pixel-comparison/baselines/`.
- Update mode: `UPDATE_BASELINES=true pnpm test:sanity`.

**AI Chat Validation** (`ai-evaluator.ts`):
- Uses Google AI (Gemini) to evaluate chat responses semantically.
- Requires `GOOGLE_AI_API_KEY` env var.
- Validates LLM output quality without hardcoded string matching.

## Environment Variables

**Required** (all platforms):
- `PLATFORM`: `android` or `ios`
- `TEST_PHONE_NUMBER`: 10-digit Indian mobile number
- `TEST_OTP`: OTP for login
- `AUTO_OTP`: `true` or `false`

**Core optional**:
- `APP_FLAVOR`: `beta` (default), `prod`, or `local`
- `FRESH_INSTALL_APP`: `false` (default), `true`, or `first`
- `ANDROID_REPO_PATH`: Path to lighthouse-android (default: `../lighthouse-android`)
- `IOS_REPO_PATH`: Path to lighthouse-ios (default: `../lighthouse-ios`)

**Portal URLs** (with sensible defaults if not set):
- `PORTAL_URL_BETA`, `PORTAL_URL_PROD`, `PORTAL_URL_LOCAL`

**Merchant/Shop config** (required for data-source tests):
- `TEST_MERCHANT_BETA`, `TEST_SHOP_BETA`, `TEST_SHOP_ID_BETA` (and variants for prod/local)
- `TEST_GOOGLE_ACCOUNT_NAME`, `TEST_SHOPIFY_SHOP_NAME`, `TEST_SHOPIFY_TOTP_SECRET`, `TEST_META_EMAIL`, `TEST_META_PASSWORD`, `TEST_JUSPAY_ACCOUNT_NAME`, `TEST_JUSPAY_MERCHANT_ID`

**AI & Visual**:
- `GOOGLE_AI_API_KEY`: Google AI key for LLM evaluation
- `UPDATE_BASELINES`: `true` to capture new visual baselines

**iOS-specific**:
- `DEVICE_TYPE`: `simulator` or `real`
- `SIMULATOR_NAME`, `SIMULATOR_VERSION`, `SIMULATOR_UDID`, `REAL_DEVICE_UDID`
- `XCODE_ORG_ID`: Xcode team ID (real device only)
- `APPIUM_HOST`, `APPIUM_PORT`: Appium server address (default: `127.0.0.1:4723`)

**Android-specific**:
- `ADB_HOST`, `ADB_PORT`: ADB connection (default: `127.0.0.1:5037`)

All env vars are documented in `.env.example`.

## Adding New Tests

1. **Create a new spec file** under `tests/sanity/`, `tests/e2e/`, `tests/hitl/`, or another suite folder.
2. **Import utilities from `tests/utils/`**: Use `deviceManager`, `clickElement()`, `fillInput()`, etc.
3. **Import config from `tests/config/`**: Use `isAndroid`, `isIOS`, `getDashboardUrl()`, etc.
4. **Use `page: Page`**: All helpers accept the abstract `Page` type; platform-specific branching should be rare.
5. **Add locators to `tests/locators/app.locators.ts`** if needed (use CSS `data-pw` / `testid` selectors, never XPath).
6. **Run type check**: `pnpm type:check`

**Pattern**: Helpers in `tests/sanity/helpers/` are platform-agnostic functions that accept `(page: Page, ...args)` and orchestrate multiple element interactions.

## Locator Strategy

All element selectors use **CSS `data-pw` / `testid` attributes** defined in `tests/locators/app.locators.ts`. These work identically on Android (Playwright WebView) and iOS (Appium WebView). **Never use XPath**—it breaks the iOS locator adapter and is unreliable across platforms.

## Visual Regression

The `pixelmatch` engine compares screenshots pixel-by-pixel:

- **Baseline storage**: `tests/pixel-comparison/baselines/`
- **Capture mode**: Set `UPDATE_BASELINES=true` before running tests
- **Compare mode** (default): Run tests normally to compare against baselines
- **Config**: `tests/config/visual-config.ts` (threshold, max-diff-percentage)

Visual checkpoints are typically placed in sanity helpers for smoke testing of key screens.

## Test Artifacts & Cleanup

**`test-cleanup.ts`** manages:
- Screenshots (on failure, or via `captureFailureScreenshot()`)
- ADB screen recordings (Android only, via `startScreenRecording()` / `stopScreenRecording()`)
- Test reports (Playwright HTML, JUnit XML, Jest HTML)
- Artifact directory: `test-results/` (reports, artifacts, screenshots)

Reports are opened automatically on test failure (if not in CI).

## Key Type Definitions

- **`Page`** (`@playwright/test`): Union of Playwright `Page` and WebdriverIO `Browser`; used by all helpers.
- **`IDeviceManager`**: Interface defining device lifecycle (connect, launch, close) and WebView access.
- **`Platform`**: `'android' | 'ios'`
- **`AndroidAppConfig` / `IOSAppConfig`**: Flavor-specific app metadata (package/bundle ID, paths, display name).

## Troubleshooting Common Patterns

### Android Device Not Found
- Check `adb devices` to confirm device/emulator is connected.
- Verify `PLATFORM=android` is set.
- If remote emulator, set `ADB_HOST` and `ADB_PORT`.

### iOS: Appium Not Reachable
- Start Appium in a separate terminal: `npx appium` (or `pnpm dlx appium`).
- Verify `APPIUM_HOST` and `APPIUM_PORT` match.
- Check if WDA (WebDriverAgent) failed; restart Appium.

### iOS: Simulator Not Found
- Verify `SIMULATOR_NAME` and `SIMULATOR_VERSION` exist: `xcrun simctl list devices available`
- Check if the Xcode runtime is installed: `xcode-select --print-path`

### Platform-Agnostic Test Fails on iOS but Not Android
- Check if the helper uses Playwright APIs that aren't properly wrapped in `wrapDriverAsPage()`.
- Verify the locator exists in the app's WebView (not native).
- Review `element-helpers.ts` for fallback strategies.

### WDA Connection Lost
- This is a known iOS issue. `DeviceManager.isWdaConnectionError()` detects it.
- The sanity suite has retry logic for recoverable errors.
- Restart Appium and re-run the test.

## Repository Layout

- **`tests/`**: All test code (specs, helpers, utils, config, locators, data)
- **`scripts/`**: Shell scripts for app installation (`install-android.sh`, `install-ios.sh`)
- **`playwright.config.ts`**: Playwright configuration (Android runner)
- **`jest.config.cjs`**: Jest configuration (iOS runner)
- **`tsconfig.json`**: TypeScript configuration
- **`package.json`**: Dependencies and npm scripts
- **`.env.example`**: Environment variable template
- **`pnpm-lock.yaml`**: Locked dependency versions

The `lighthouse-android` and `lighthouse-ios` repos are **external** and responsible only for building and installing the app binaries.

## Notable Patterns & Design Decisions

1. **Platform abstraction via `IDeviceManager`**: A single interface lets all test code run on both platforms. Conditional branching with `isAndroid`/`isIOS` is minimal and used only for rare platform-specific quirks.

2. **Configuration as a service**: `app.config.ts` centralizes flavor, repo paths, timeouts, and URLs. Tests import simple getters rather than managing configuration directly.

3. **Sequential test execution**: Both Playwright and Jest configs enforce `workers: 1` to ensure the mobile device runs one test at a time. Parallelization across tests is not supported.

4. **Helper-first architecture**: Complex test flows (login, chat, data sources) are extracted into reusable helpers in `tests/*/helpers/`. Spec files orchestrate these helpers rather than writing inline interactions.

5. **Pixel-perfect visual validation**: Critical UI changes are validated with pixelmatch to catch layout/styling regressions that functional checks might miss.

6. **AI-assisted evaluation**: Google AI (Gemini) is used to evaluate LLM chat responses semantically rather than brittle string matching.

7. **WDA resilience**: iOS helpers have built-in retry logic and WDA connection detection to handle Appium/iOS instability gracefully.

