/**
 * Screenshot Helper - Captures screenshots on test failures
 * 
 * Usage:
 *   await captureScreenshot(driver, 'phase-3-login-failed');
 *   // Returns: /path/to/test-results/screenshots/phase-3-login-failed-2026-02-11T12-30-00.png
 */

import { Browser } from 'webdriverio';
import * as fs from 'fs';
import * as path from 'path';

// Results directory
const RESULTS_DIR = path.resolve(process.cwd(), 'test-results');
const SCREENSHOTS_DIR = path.join(RESULTS_DIR, 'screenshots');

/**
 * Ensure screenshots directory exists
 */
function ensureScreenshotsDir(): void {
  if (!fs.existsSync(SCREENSHOTS_DIR)) {
    fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
  }
}

/**
 * Generate timestamp string for filenames
 */
function getTimestamp(): string {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

/**
 * Capture a screenshot and save to disk
 * 
 * @param driver - WebDriverIO browser instance
 * @param name - Base name for the screenshot file
 * @returns Full path to saved screenshot, or null if capture failed
 */
export async function captureScreenshot(
  driver: Browser,
  name: string
): Promise<string | null> {
  try {
    ensureScreenshotsDir();
    
    const timestamp = getTimestamp();
    const filename = `${name}-${timestamp}.png`;
    const filepath = path.join(SCREENSHOTS_DIR, filename);
    
    // Take screenshot via WebDriverIO
    const base64 = await driver.takeScreenshot();
    const buffer = Buffer.from(base64, 'base64');
    
    fs.writeFileSync(filepath, buffer);
    console.log(`📸 Screenshot saved: ${filepath}`);
    
    return filepath;
  } catch (error) {
    console.error(`❌ Failed to capture screenshot: ${(error as Error).message}`);
    return null;
  }
}

/**
 * Get screenshot as base64 string (for embedding in HTML reports)
 * 
 * @param driver - WebDriverIO browser instance
 * @returns Base64 encoded PNG string, or null if capture failed
 */
export async function getScreenshotBase64(driver: Browser): Promise<string | null> {
  try {
    const base64 = await driver.takeScreenshot();
    return base64;
  } catch (error) {
    console.error(`❌ Failed to capture screenshot: ${(error as Error).message}`);
    return null;
  }
}

/**
 * Read screenshot from file and return as base64 (for embedding in HTML)
 * 
 * @param filepath - Path to the screenshot file
 * @returns Base64 encoded PNG string, or null if file doesn't exist
 */
export function getScreenshotBase64FromFile(filepath: string): string | null {
  try {
    if (!fs.existsSync(filepath)) {
      return null;
    }
    const buffer = fs.readFileSync(filepath);
    return buffer.toString('base64');
  } catch (error) {
    console.error(`❌ Failed to read screenshot: ${(error as Error).message}`);
    return null;
  }
}

/**
 * Clean up old screenshots (utility for maintenance)
 * 
 * @param maxAgeDays - Delete screenshots older than this many days
 */
export function cleanOldScreenshots(maxAgeDays: number = 7): void {
  try {
    if (!fs.existsSync(SCREENSHOTS_DIR)) {
      return;
    }
    
    const now = Date.now();
    const maxAgeMs = maxAgeDays * 24 * 60 * 60 * 1000;
    
    const files = fs.readdirSync(SCREENSHOTS_DIR);
    for (const file of files) {
      const filepath = path.join(SCREENSHOTS_DIR, file);
      const stats = fs.statSync(filepath);
      
      if (now - stats.mtimeMs > maxAgeMs) {
        fs.unlinkSync(filepath);
        console.log(`🗑️ Deleted old screenshot: ${file}`);
      }
    }
  } catch (error) {
    console.error(`⚠️ Failed to clean old screenshots: ${(error as Error).message}`);
  }
}

export default {
  captureScreenshot,
  getScreenshotBase64,
  getScreenshotBase64FromFile,
  cleanOldScreenshots,
};
