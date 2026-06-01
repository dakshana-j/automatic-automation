/**
 * Platform Configuration
 *
 * Reads the PLATFORM env var and returns the correct device manager.
 * All test code imports from here instead of importing platform-specific managers directly.
 *
 * Usage:
 *   PLATFORM=android pnpm test:sanity
 *   PLATFORM=ios     pnpm test:sanity:ios
 */

import * as dotenv from 'dotenv';
import * as path from 'path';

// Load .env file from tests folder
const cwd = process.cwd();
const workspaceRoot = cwd.includes('/tests') ? path.resolve(cwd, '..') : cwd;
dotenv.config({ path: path.resolve(workspaceRoot, 'tests/.env') });

export type Platform = 'android' | 'ios';

/**
 * The active platform — set via PLATFORM env var.
 * Defaults to 'android' for backward compatibility.
 */
export const PLATFORM: Platform = (process.env.PLATFORM as Platform) || 'android';

if (PLATFORM !== 'android' && PLATFORM !== 'ios') {
  throw new Error(
    `Invalid PLATFORM="${process.env.PLATFORM}". Must be "android" or "ios".`
  );
}

console.log(`🔧 Platform: ${PLATFORM.toUpperCase()}`);

/**
 * Returns true when running on iOS.
 */
export const isIOS = PLATFORM === 'ios';

/**
 * Returns true when running on Android.
 */
export const isAndroid = PLATFORM === 'android';
