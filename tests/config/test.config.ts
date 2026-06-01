/**
 * Test Configuration for iOS Automation
 *
 * Uses APP_FLAVOR from environment to select app configuration.
 * Supports both real devices and simulators via DEVICE_TYPE.
 * Matches the structure used in lighthouse-android.
 *
 * Device auto-detection: Set REAL_DEVICE_UDID=auto to auto-detect connected device.
 */

import { execSync } from 'child_process';
import { APP_CONFIG, IOS_TIMEOUTS, APP_FLAVOR, getMerchantShopConfig } from './app.config.js';

/**
 * Auto-detect connected iOS device UDID and info
 */
function detectConnectedDevice(): { udid: string; name: string; version: string } | null {
  try {
    // Check if libimobiledevice is installed
    try {
      execSync('which idevice_id', { stdio: 'pipe' });
    } catch {
      throw new Error('libimobiledevice not installed. Run: brew install libimobiledevice');
    }

    const udid = execSync('idevice_id -l 2>/dev/null | head -1', { encoding: 'utf-8' }).trim();
    if (!udid) {
      return null;
    }

    // Get device name
    let name = 'iPhone';
    try {
      name = execSync(`ideviceinfo -u "${udid}" -k DeviceName 2>/dev/null`, {
        encoding: 'utf-8',
      }).trim();
    } catch {
      // Default to iPhone if name lookup fails
    }

    // Get iOS version
    let version = '18.0';
    try {
      version = execSync(`ideviceinfo -u "${udid}" -k ProductVersion 2>/dev/null`, {
        encoding: 'utf-8',
      }).trim();
    } catch {
      // Default to 18.0 if version lookup fails
    }

    console.log(`📱 Auto-detected device: ${name} (${udid}) running iOS ${version}`);
    return { udid, name, version };
  } catch {
    return null;
  }
}

// Validate required env variables
if (!process.env.DEVICE_TYPE) {
  throw new Error('Missing required .env variable: DEVICE_TYPE (must be "real" or "simulator")');
}

// Determine device type (real or simulator)
export const DEVICE_TYPE = process.env.DEVICE_TYPE;
export const isRealDevice = DEVICE_TYPE === 'real';

export interface DeviceConfig {
  name: string;
  platformVersion: string;
  udid: string;
  isRealDevice: boolean;
  xcodeOrgId?: string;
  xcodeSigningId?: string;
}

export interface TestConfig {
  appium: {
    host: string;
    port: number;
  };
  device: DeviceConfig;
  app: {
    bundleId: string;
    appPath: string;
    displayName: string;
    flavor: string;
  };
  timeouts: {
    implicit: number;
    explicit: number;
    pageLoad: number;
    defaultTimeout: number;
    otpTimeout: number;
    pollInterval: number;
  };
  testData: {
    phoneNumber: string;
    newUserPhoneNumber: string;
    otp: string;
  };
  merchant: {
    name: string;
    shop: string;
    shopId: string;
  };
}

// Get device config based on DEVICE_TYPE
function getDeviceConfig(): DeviceConfig {
  if (isRealDevice) {
    const udidEnv = process.env.REAL_DEVICE_UDID;

    // Auto-detect device if UDID is "auto" or not set
    if (!udidEnv || udidEnv === 'auto') {
      const detected = detectConnectedDevice();
      if (!detected) {
        throw new Error(
          '❌ No iOS device connected. Please connect your iPhone via USB and unlock it.'
        );
      }
      return {
        name: detected.name,
        platformVersion: detected.version,
        udid: detected.udid,
        isRealDevice: true,
        xcodeOrgId: process.env.XCODE_ORG_ID,
        xcodeSigningId: process.env.XCODE_SIGNING_ID,
      };
    }
    
    // Use explicit UDID from .env, but auto-detect name/version if set to "auto"
    const deviceNameEnv = process.env.REAL_DEVICE_NAME;
    const deviceVersionEnv = process.env.REAL_DEVICE_VERSION;
    
    // If name or version is "auto", fetch them from the device
    let deviceName = deviceNameEnv;
    let deviceVersion = deviceVersionEnv;
    
    if (deviceNameEnv === 'auto' || deviceVersionEnv === 'auto') {
      try {
        if (deviceNameEnv === 'auto') {
          deviceName = execSync(`ideviceinfo -u "${udidEnv}" -k DeviceName 2>/dev/null`, { encoding: 'utf-8' }).trim() || 'iPhone';
        }
        if (deviceVersionEnv === 'auto') {
          deviceVersion = execSync(`ideviceinfo -u "${udidEnv}" -k ProductVersion 2>/dev/null`, { encoding: 'utf-8' }).trim() || '18.0';
        }
      } catch {
        // Fallback to defaults if detection fails
        if (deviceNameEnv === 'auto') deviceName = 'iPhone';
        if (deviceVersionEnv === 'auto') deviceVersion = '18.0';
      }
    }
    
    if (!deviceName || !deviceVersion) {
      throw new Error('Missing required .env variables: REAL_DEVICE_NAME, REAL_DEVICE_VERSION (or set to "auto" for detection)');
    }
    
    return {
      name: deviceName,
      platformVersion: deviceVersion,
      udid: udidEnv,
      isRealDevice: true,
      xcodeOrgId: process.env.XCODE_ORG_ID,
      xcodeSigningId: process.env.XCODE_SIGNING_ID,
    };
  } else {
    if (
      !process.env.SIMULATOR_NAME ||
      !process.env.SIMULATOR_VERSION ||
      !process.env.SIMULATOR_UDID
    ) {
      throw new Error(
        'Missing required .env variables: SIMULATOR_NAME, SIMULATOR_VERSION, SIMULATOR_UDID'
      );
    }
    return {
      name: process.env.SIMULATOR_NAME,
      platformVersion: process.env.SIMULATOR_VERSION,
      udid: process.env.SIMULATOR_UDID,
      isRealDevice: false,
    };
  }
}

// Get merchant/shop config based on APP_FLAVOR
const merchantShopConfig = getMerchantShopConfig();

// Validate required Appium and test data env variables
if (!process.env.APPIUM_HOST || !process.env.APPIUM_PORT) {
  throw new Error('Missing required .env variables: APPIUM_HOST, APPIUM_PORT');
}
if (!process.env.TEST_PHONE_NUMBER || !process.env.TEST_OTP) {
  throw new Error('Missing required .env variables: TEST_PHONE_NUMBER, TEST_OTP');
}

export const config: TestConfig = {
  appium: {
    host: process.env.APPIUM_HOST!,
    port: parseInt(process.env.APPIUM_PORT!, 10),
  },
  device: getDeviceConfig(),
  app: {
    bundleId: APP_CONFIG.bundleId,
    appPath: APP_CONFIG.appPath || '',
    displayName: APP_CONFIG.displayName,
    flavor: APP_FLAVOR,
  },
  timeouts: {
    implicit: 10000,
    explicit: 30000,
    pageLoad: IOS_TIMEOUTS.webview,
    defaultTimeout: IOS_TIMEOUTS.default,
    otpTimeout: IOS_TIMEOUTS.otp,
    pollInterval: IOS_TIMEOUTS.poll,
  },
  testData: {
    phoneNumber: process.env.TEST_PHONE_NUMBER!,
    newUserPhoneNumber: process.env.TEST_NEW_USER_PHONE_NUMBER!,
    otp: process.env.TEST_OTP!,
  },
  merchant: {
    name: merchantShopConfig.merchant,
    shop: merchantShopConfig.shop,
    shopId: merchantShopConfig.shopId,
  },
};

export default config;
