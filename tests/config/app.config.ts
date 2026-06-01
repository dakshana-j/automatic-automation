/**
 * Unified App Configuration
 *
 * Merges Android and iOS app flavor configs into a single module.
 * Uses PLATFORM + APP_FLAVOR to determine which config to expose.
 *
 * Android: resolves APK paths relative to ANDROID_REPO_PATH
 * iOS:     resolves .app paths relative to IOS_REPO_PATH
 */

import * as dotenv from 'dotenv';
import * as path from 'path';
import { PLATFORM } from './platform.config.js';

// Resolve workspace root
const cwd = process.cwd();
const workspaceRoot = cwd.includes('/tests') ? path.resolve(cwd, '..') : cwd;

dotenv.config({ path: path.resolve(workspaceRoot, 'tests/.env') });

// ── Validate APP_FLAVOR ────────────────────────────────────────────────────
if (!process.env.APP_FLAVOR) {
  throw new Error(
    'Missing required .env variable: APP_FLAVOR (must be "beta", "prod", or "local")'
  );
}

export const APP_FLAVOR = process.env.APP_FLAVOR as 'beta' | 'prod' | 'local';

const validFlavors = ['beta', 'prod', 'local'];
if (!validFlavors.includes(APP_FLAVOR)) {
  throw new Error(`Invalid APP_FLAVOR: "${APP_FLAVOR}". Must be one of: beta, prod, local`);
}

// ── Repo paths ─────────────────────────────────────────────────────────────
const ANDROID_REPO_PATH = process.env.ANDROID_REPO_PATH || path.resolve(workspaceRoot, '../lighthouse-android');
const IOS_REPO_PATH = process.env.IOS_REPO_PATH || path.resolve(workspaceRoot, '../lighthouse-ios');

// ── Android app config ─────────────────────────────────────────────────────
export interface AndroidAppConfig {
  packageName: string;
  activityName: string;
  displayName: string;
  apkPath?: string;
}

const ANDROID_APP_CONFIGS: Record<string, AndroidAppConfig> = {
  beta: {
    packageName: 'in.juspay.lighthouse.beta',
    activityName: 'in.juspay.lighthouse.SplashScreenActivity',
    displayName: 'Lighthouse Beta',
    apkPath: path.resolve(ANDROID_REPO_PATH, 'app/build/outputs/apk/beta/debug/app-beta-debug.apk'),
  },
  prod: {
    packageName: 'in.juspay.lighthouse',
    activityName: 'in.juspay.lighthouse.SplashScreenActivity',
    displayName: 'Lighthouse Production',
    apkPath: path.resolve(ANDROID_REPO_PATH, 'app/build/outputs/apk/prod/release/app-prod-release.apk'),
  },
  local: {
    packageName: 'in.juspay.lighthouse.local',
    activityName: 'in.juspay.lighthouse.SplashScreenActivity',
    displayName: 'Lighthouse Local',
    apkPath: path.resolve(ANDROID_REPO_PATH, 'app/build/outputs/apk/local/debug/app-local-debug.apk'),
  },
};

// ── iOS app config ─────────────────────────────────────────────────────────
export interface IOSAppConfig {
  bundleId: string;
  displayName: string;
  appPath?: string;
}

const IOS_APP_CONFIGS: Record<string, IOSAppConfig> = {
  beta: {
    bundleId: 'in.juspay.lighthouse.beta',
    displayName: 'Lighthouse Beta',
    appPath: path.resolve(IOS_REPO_PATH, 'build/Build/Products/Debug-iphonesimulator/Automatic.app'),
  },
  prod: {
    bundleId: 'in.juspay.lighthouse',
    displayName: 'Lighthouse',
    appPath: path.resolve(IOS_REPO_PATH, 'build/Build/Products/Release-iphonesimulator/Automatic.app'),
  },
  local: {
    bundleId: 'in.juspay.lighthouse.dev',
    displayName: 'Lighthouse Dev',
    appPath: path.resolve(IOS_REPO_PATH, 'build/Build/Products/Debug-iphonesimulator/Automatic.app'),
  },
};

// ── Export the right config based on PLATFORM ─────────────────────────────
export const ANDROID_APP_CONFIG: AndroidAppConfig = ANDROID_APP_CONFIGS[APP_FLAVOR];
export const IOS_APP_CONFIG: IOSAppConfig = IOS_APP_CONFIGS[APP_FLAVOR];

// Generic display name / flavor helpers used by both platforms
export const APP_DISPLAY_NAME =
  PLATFORM === 'ios' ? IOS_APP_CONFIG.displayName : ANDROID_APP_CONFIG.displayName;

// ── Timeouts ───────────────────────────────────────────────────────────────
export const ANDROID_TIMEOUTS = {
  default: 30000,
  webview: 60000,
  appLaunch: 10000,
  command: 5000,
};

export const IOS_TIMEOUTS = {
  default: 60000,
  webview: 60000,
  appLaunch: 120000,
  wda: 120000,
  otp: 60000,
  poll: 10000,
};

// ── Portal URLs ────────────────────────────────────────────────────────────
const getPortalUrl = (flavor: string): string => {
  const envVarMap: Record<string, string> = {
    beta: 'PORTAL_URL_BETA',
    prod: 'PORTAL_URL_PROD',
    local: 'PORTAL_URL_LOCAL',
  };

  const envVar = envVarMap[flavor];
  if (!envVar) throw new Error(`Unknown flavor: ${flavor}`);

  const url = process.env[envVar];
  if (!url) throw new Error(`Missing required .env variable: ${envVar}`);
  return url;
};

export const getDashboardUrl = (): string => getPortalUrl(APP_FLAVOR);

// ── Merchant / Shop config ─────────────────────────────────────────────────
export const getMerchantShopConfig = () => {
  const flavorUpper = APP_FLAVOR.toUpperCase();
  const merchantEnvVar = `TEST_MERCHANT_${flavorUpper}`;
  const shopEnvVar = `TEST_SHOP_${flavorUpper}`;
  const shopIdEnvVar = `TEST_SHOP_ID_${flavorUpper}`;

  const merchant = process.env[merchantEnvVar];
  const shop = process.env[shopEnvVar];
  const shopId = process.env[shopIdEnvVar];

  if (!merchant || !shop) {
    throw new Error(
      `Missing required .env variables for ${APP_FLAVOR} flavor: ${merchantEnvVar}, ${shopEnvVar}`
    );
  }
  if (!shopId) {
    throw new Error(
      `Missing required .env variable for ${APP_FLAVOR} flavor: ${shopIdEnvVar}`
    );
  }

  return { merchant, shop, shopId };
};

// ── Fresh install helpers ──────────────────────────────────────────────────
export const isFreshInstallEnabled = (): boolean => {
  const val = process.env.FRESH_INSTALL_APP?.toLowerCase();
  return val === 'true' || val === '1' || val === 'yes';
};

export const isFreshInstallFirstOnly = (): boolean => {
  return process.env.FRESH_INSTALL_APP?.toLowerCase() === 'first';
};

// ── Info helpers ───────────────────────────────────────────────────────────
export const getCurrentAppInfo = () => {
  if (PLATFORM === 'ios') {
    return {
      name: IOS_APP_CONFIG.displayName,
      bundleId: IOS_APP_CONFIG.bundleId,
      flavor: APP_FLAVOR,
      platform: 'ios' as const,
    };
  }
  return {
    name: ANDROID_APP_CONFIG.displayName,
    package: ANDROID_APP_CONFIG.packageName,
    activity: ANDROID_APP_CONFIG.activityName,
    flavor: APP_FLAVOR,
    platform: 'android' as const,
  };
};

// Backward-compat alias used by iOS test.config.ts
export const APP_CONFIG = IOS_APP_CONFIG;
