/**
 * Test Cleanup Utilities
 *
 * Platform-aware helpers for:
 * - Cleaning test artifacts before/after runs
 * - Android screen recording (via ADB)
 * - Screenshot capture
 * - Failure screenshots
 */

import { promises as fs } from 'fs';
import path from 'path';
import { exec } from 'child_process';
import { promisify } from 'util';
import { PLATFORM } from '../config/platform.config.js';

const execAsync = promisify(exec);

// ── Directory cleanup ────────────────────────────────────────────────────

/**
 * Clean all screenshots, recordings, and playwright artifacts before starting tests
 */
export async function cleanTestArtifacts(): Promise<void> {
  console.log('🧹 Cleaning test artifacts...');

  const dirsToClean = [
    './test-results/recordings',
    './test-results/screenshots',
    // Note: do NOT clean ./test-results/playwright-artifacts — Playwright uses it internally during the run
    './test-results/playwright',
  ];

  for (const dir of dirsToClean) {
    try {
      const fullPath = path.resolve(process.cwd(), dir);
      try {
        await fs.access(fullPath);
      } catch {
        console.log(`   ℹ️  Directory doesn't exist: ${dir}`);
        continue;
      }

      const files = await fs.readdir(fullPath);
      if (files.length === 0) {
        console.log(`   ✅ Already clean: ${dir}`);
        continue;
      }

      for (const file of files) {
        const filePath = path.join(fullPath, file);
        const stat = await fs.stat(filePath);
        if (stat.isDirectory()) {
          await fs.rm(filePath, { recursive: true, force: true });
        } else {
          await fs.unlink(filePath);
        }
      }

      console.log(`   ✅ Cleaned: ${dir} (${files.length} items removed)`);
    } catch (e) {
      console.log(`   ⚠️  Failed to clean ${dir}:`, e);
    }
  }

  console.log('✅ Test artifacts cleanup complete\n');
}

// ── Android screen recording ─────────────────────────────────────────────

/**
 * Start Android screen recording via ADB.
 * No-op / skipped gracefully on iOS.
 */
export async function startScreenRecording(
  device: any, // AndroidDevice
  testName: string,
  maxDuration: number = 600
): Promise<{ videoPath: string; timestamp: string }> {
  if (PLATFORM === 'ios') {
    console.log('ℹ️ Screen recording via ADB not available on iOS');
    return { videoPath: '', timestamp: '' };
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const sanitizedTestName = testName.replace(/[^a-zA-Z0-9-]/g, '-');
  const videoPath = `/sdcard/${sanitizedTestName}-${timestamp}.mp4`;
  const serial = device.serial();

  console.log(`🎥 Starting screen recording: ${videoPath}`);

  await execAsync(`adb -s ${serial} shell pkill -9 screenrecord 2>/dev/null`).catch(() => {});
  await new Promise((resolve) => setTimeout(resolve, 500));

  let recordError = false;

  exec(
    `adb -s ${serial} shell screenrecord --time-limit ${maxDuration} ${videoPath}`,
    (error, _stdout, stderr) => {
      if (error && !error.killed) {
        recordError = true;
        if (stderr) console.log(`🎥 screenrecord: ${stderr.trim()}`);
      }
    }
  );

  await new Promise((resolve) => setTimeout(resolve, 2000));

  if (recordError) {
    console.log('ℹ️ Screen recording not available on this device — skipping');
  } else {
    try {
      const { stdout } = await execAsync(`adb -s ${serial} shell pidof screenrecord`);
      if (stdout.trim()) {
        console.log(`✅ Screen recording active (PID: ${stdout.trim()})`);
      } else {
        console.log('ℹ️ Screen recording not available on this device — skipping');
      }
    } catch {
      console.log('ℹ️ Screen recording not available on this device — skipping');
    }
  }

  return { videoPath, timestamp };
}

/**
 * Stop Android screen recording and pull video file to local machine.
 */
export async function stopScreenRecording(
  device: any, // AndroidDevice
  videoPath: string,
  testName: string,
  timestamp: string
): Promise<string> {
  if (PLATFORM === 'ios' || !videoPath) return '';

  const serial = device.serial();

  let isRunning = false;
  try {
    const { stdout } = await execAsync(`adb -s ${serial} shell pidof screenrecord`);
    isRunning = !!stdout.trim();
  } catch {}

  if (!isRunning) return '';

  console.log('🎬 Stopping screen recording...');

  await execAsync(`adb -s ${serial} shell pkill -2 screenrecord`).catch(() => {});
  await new Promise((resolve) => setTimeout(resolve, 3000));

  try {
    const { stdout } = await execAsync(
      `adb -s ${serial} shell "stat -c%s ${videoPath} 2>/dev/null || echo 0"`
    );
    const size = parseInt(stdout.trim(), 10);

    if (size > 0) {
      const localVideoDir = path.resolve(process.cwd(), './test-results/recordings');
      await fs.mkdir(localVideoDir, { recursive: true });
      const sanitizedTestName = testName.replace(/[^a-zA-Z0-9-]/g, '-');
      const localVideoPath = path.join(localVideoDir, `${sanitizedTestName}-${timestamp}.mp4`);

      await execAsync(`adb -s ${serial} pull "${videoPath}" "${localVideoPath}"`);
      await execAsync(`adb -s ${serial} shell rm -f "${videoPath}"`).catch(() => {});

      console.log(`✅ Screen recording saved (${(size / 1024 / 1024).toFixed(1)} MB): ${localVideoPath}`);
      return localVideoPath;
    }
  } catch {}

  console.log('ℹ️ No screen recording available');
  return '';
}

// ── Screenshot utilities ─────────────────────────────────────────────────

/**
 * Capture a screenshot from Android device via ADB.
 */
export async function captureScreenshot(
  device: any,
  testName: string,
  description: string = ''
): Promise<string> {
  if (PLATFORM === 'ios') {
    console.log('ℹ️ Use Appium driver.takeScreenshot() for iOS screenshots');
    return '';
  }

  try {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const sanitizedTestName = testName.replace(/[^a-zA-Z0-9-]/g, '-');
    const sanitizedDesc = description.replace(/[^a-zA-Z0-9-]/g, '-');
    const filename = sanitizedDesc
      ? `${sanitizedTestName}-${sanitizedDesc}-${timestamp}.png`
      : `${sanitizedTestName}-${timestamp}.png`;

    const devicePath = `/sdcard/${filename}`;
    console.log(`📸 Capturing screenshot: ${filename}`);

    await device.shell(`screencap -p ${devicePath}`);

    const localScreenshotDir = path.resolve(process.cwd(), './test-results/screenshots');
    await fs.mkdir(localScreenshotDir, { recursive: true });

    const localPath = path.join(localScreenshotDir, filename);
    const serial = device.serial();
    await execAsync(`adb -s ${serial} pull ${devicePath} "${localPath}"`);
    await device.shell(`rm ${devicePath}`);

    console.log(`✅ Screenshot saved: ${localPath}`);
    return localPath;
  } catch (e) {
    console.log('⚠️ Failed to capture screenshot:', e);
    throw e;
  }
}

/**
 * Capture a failure screenshot and attach to test results (Android).
 */
export async function captureFailureScreenshot(
  device: any,
  testName: string,
  error: Error | unknown,
  testInfo: any // Playwright TestInfo
): Promise<string | null> {
  if (PLATFORM === 'ios') return null;

  try {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const sanitizedTestName = testName.replace(/[^a-zA-Z0-9-]/g, '-');
    const errorMessage = error instanceof Error ? error.message.substring(0, 50) : 'unknown-error';
    const sanitizedError = errorMessage.replace(/[^a-zA-Z0-9-]/g, '-');
    const filename = `FAILURE-${sanitizedTestName}-${sanitizedError}-${timestamp}.png`;

    const devicePath = `/sdcard/${filename}`;
    console.log(`\n📸 Capturing failure screenshot: ${filename}`);

    await device.shell(`screencap -p ${devicePath}`);

    const localScreenshotDir = path.resolve(process.cwd(), './test-results/screenshots');
    await fs.mkdir(localScreenshotDir, { recursive: true });

    const localPath = path.join(localScreenshotDir, filename);
    const serial = device.serial();
    await execAsync(`adb -s ${serial} pull ${devicePath} "${localPath}"`);
    await device.shell(`rm ${devicePath}`);

    await testInfo.attach('failure-screenshot', { path: localPath, contentType: 'image/png' });
    console.log('✅ Failure screenshot attached to test results');
    return localPath;
  } catch (e) {
    console.log('⚠️ Failed to capture failure screenshot:', e);
    return null;
  }
}

/**
 * Open Playwright HTML report automatically (macOS/Linux/Windows)
 */
export async function openPlaywrightReport(force = false): Promise<void> {
  try {
    const reportPath = path.resolve(process.cwd(), './test-results/playwright/index.html');
    try {
      await fs.access(reportPath);
    } catch {
      console.log('ℹ️ No Playwright report found to open');
      return;
    }

    console.log('📊 Opening Playwright HTML report...');
    const platform = process.platform;
    let openCommand: string;

    if (platform === 'darwin') openCommand = `open "${reportPath}"`;
    else if (platform === 'linux') openCommand = `xdg-open "${reportPath}"`;
    else if (platform === 'win32') openCommand = `start "" "${reportPath}"`;
    else { console.log('⚠️ Unsupported platform for auto-opening report'); return; }

    await execAsync(openCommand);
    console.log('✅ Playwright report opened in browser');
  } catch (e) {
    console.log('⚠️ Failed to open Playwright report:', e);
  }
}
