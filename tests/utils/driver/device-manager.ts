/**
 * Device Manager — platform-aware singleton.
 *
 * Import from here in all test files:
 *   import { deviceManager } from '../utils/driver/device-manager.js';
 *
 * The correct implementation is selected automatically based on PLATFORM env var.
 */

import { PLATFORM } from '../../config/platform.config.js';
import { androidDeviceManager } from './android-device-manager.js';
import { iosDeviceManager } from './ios-device-manager.js';
import type { IDeviceManager } from './i-device-manager.js';

export type { IDeviceManager };

export const deviceManager: IDeviceManager =
  PLATFORM === 'ios' ? iosDeviceManager : androidDeviceManager;

export default deviceManager;

// Re-export app config helpers for convenience (used by hitl + sanity helpers)
export { getCurrentAppInfo, isFreshInstallEnabled } from '../../config/app.config.js';

/**
 * DeviceManager namespace — provides static utilities (e.g., isWdaConnectionError)
 * that work without a device instance. Used by iOS-specific helpers.
 */
export const DeviceManager = {
  /**
   * Check if an error indicates a WDA/Appium connection failure.
   */
  isWdaConnectionError(error: Error | unknown): boolean {
    const msg = error instanceof Error ? error.message : String(error);
    return (
      msg.includes('ECONNREFUSED') ||
      msg.includes('Could not proxy command') ||
      msg.includes('Could not proxy command to the remote server') ||
      msg.includes('socket hang up') ||
      msg.includes('ECONNRESET') ||
      msg.includes('WDA connection lost')
    );
  },
};
