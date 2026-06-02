/**
 * AndroidDeviceManager
 *
 * Wraps Playwright's Android API to implement IDeviceManager.
 * Connects via ADB, launches the app, and exposes a Playwright Page
 * backed by the app's WebView.
 */

import { _android as android, AndroidDevice, Page } from '@playwright/test';
import { execSync } from 'child_process';
import * as path from 'path';
import * as fs from 'fs';
import type { IDeviceManager } from './i-device-manager.js';
import {
  ANDROID_APP_CONFIG,
  ANDROID_TIMEOUTS,
  getCurrentAppInfo,
  isFreshInstallEnabled,
} from '../../config/app.config.js';
import { APP_FLAVOR } from '../../config/app.config.js';

export { getCurrentAppInfo, isFreshInstallEnabled };

export class AndroidDeviceManager implements IDeviceManager {
  private device: AndroidDevice | null = null;
  private webviewPage: Page | null = null;
  private adbReverseSetup = false;

  // ── ADB reverse proxy for local flavor ──────────────────────────────────

  private async setupAdbReverse(): Promise<void> {
    if (APP_FLAVOR !== 'local') return;
    try {
      console.log('🔌 Setting up ADB reverse proxy for local flavor...');
      execSync('adb reverse tcp:5173 tcp:5173', { stdio: 'pipe' });
      this.adbReverseSetup = true;
      console.log('✅ ADB reverse proxy: localhost:5173 → host:5173');
    } catch (error) {
      console.warn('⚠️  Failed to setup ADB reverse proxy:', (error as Error).message);
    }
  }

  private async cleanupAdbReverse(): Promise<void> {
    if (!this.adbReverseSetup) return;
    try {
      execSync('adb reverse --remove tcp:5173', { stdio: 'pipe' });
      console.log('🔌 ADB reverse proxy removed');
    } catch {
      // Ignore cleanup errors
    }
  }

  // ── IDeviceManager implementation ───────────────────────────────────────

  async connect(): Promise<AndroidDevice> {
    const adbHost = process.env.ADB_HOST || '127.0.0.1';
    const adbPort = parseInt(process.env.ADB_PORT || '5037', 10);

    console.log('🔍 Searching for Android devices...');
    const devices = await android.devices({ host: adbHost, port: adbPort });

    if (devices.length === 0) {
      throw new Error(
        '❌ No Android device found!\n' +
          '   Make sure:\n' +
          '   1. An emulator is running or device is connected\n' +
          '   2. ADB is running (try: adb devices)\n' +
          '   3. USB debugging is enabled on physical devices'
      );
    }

    this.device = devices[0];
    console.log(`✅ Connected to device: ${this.device.model()}`);
    console.log(`   Serial: ${this.device.serial()}`);

    this.device.setDefaultTimeout(ANDROID_TIMEOUTS.default);

    await this.setupAdbReverse();
    return this.device;
  }

  getDevice(): AndroidDevice {
    if (!this.device) throw new Error('Device not connected. Call connect() first.');
    return this.device;
  }

  async isAppInstalled(packageName?: string): Promise<boolean> {
    const device = this.getDevice();
    const pkg = packageName || ANDROID_APP_CONFIG.packageName;
    const result = await device.shell(`pm list packages ${pkg}`);
    return result.toString().includes(pkg);
  }

  async uninstallApp(packageName?: string): Promise<void> {
    const device = this.getDevice();
    const pkg = packageName || ANDROID_APP_CONFIG.packageName;
    console.log(`🗑️  Uninstalling app: ${pkg}`);
    const isInstalled = await this.isAppInstalled(pkg);
    if (!isInstalled) {
      console.log('⚪ App not installed, skipping uninstall');
      return;
    }
    await device.shell(`pm uninstall ${pkg}`);
    await this.wait(2000);
    console.log(`✅ App uninstalled: ${pkg}`);
  }

  async installApp(apkPath?: string, packageName?: string): Promise<void> {
    const device = this.getDevice();
    const pkg = packageName || ANDROID_APP_CONFIG.packageName;
    const apk = apkPath || ANDROID_APP_CONFIG.apkPath;

    if (!apk) {
      throw new Error('❌ No APK path provided! Set apkPath in app.config.ts or pass it explicitly.');
    }

    if (!fs.existsSync(apk)) {
      throw new Error(`❌ APK file not found: ${apk}\n   Build first: ./gradlew assembleBetaDebug`);
    }

    const stats = fs.statSync(apk);
    console.log(`📦 Installing app from: ${apk}`);
    console.log(`   APK size: ${(stats.size / 1024 / 1024).toFixed(2)} MB`);
    console.log('   ⏳ This may take 30–60 seconds...');

    const installTimeout = 120000;
    const abortController = new AbortController();
    const timeoutId = setTimeout(() => abortController.abort(), installTimeout);

    try {
      await Promise.race([
        device.installApk(apk),
        new Promise<never>((_, reject) => {
          abortController.signal.addEventListener('abort', () =>
            reject(new Error('Installation timed out after 2 minutes'))
          );
        }),
      ]);
      clearTimeout(timeoutId);
      await this.wait(3000);
    } catch (error: unknown) {
      clearTimeout(timeoutId);
      throw new Error(
        `❌ APK installation failed: ${(error as Error).message}\n   APK path: ${apk}`
      );
    }

    const installed = await this.isAppInstalled(pkg);
    if (!installed) {
      throw new Error(`❌ App installation verification failed: ${pkg}`);
    }
    console.log(`✅ App installed: ${pkg}`);
  }

  /**
   * Build the APK from source using Gradle in the lighthouse-android repo.
   * Runs ./gradlew <task> and waits for it to complete.
   * Used when FRESH_INSTALL_APP=true to guarantee the APK is up-to-date.
   */
  private async buildApk(): Promise<void> {
    const androidRepoPath =
      process.env.ANDROID_REPO_PATH ||
      path.resolve(process.cwd(), '../lighthouse-android');

    if (!fs.existsSync(androidRepoPath)) {
      throw new Error(
        `❌ lighthouse-android repo not found at: ${androidRepoPath}\n` +
          `   Set ANDROID_REPO_PATH in tests/.env or clone it next to lighthouse-tests.`
      );
    }

    const gradleTaskMap: Record<string, string> = {
      beta: 'assembleBetaDebug',
      prod: 'assembleProdRelease',
      local: 'assembleLocalDebug',
    };
    const gradleTask = gradleTaskMap[APP_FLAVOR] ?? 'assembleBetaDebug';

    console.log(`🔨 Building APK: ./gradlew ${gradleTask}`);
    console.log(`   Repo: ${androidRepoPath}`);
    console.log('   ⏳ This may take 1–3 minutes...');

    try {
      execSync(`./gradlew ${gradleTask} --console=plain`, {
        cwd: androidRepoPath,
        stdio: 'inherit',
        timeout: 300000, // 5 min max
      });
      console.log('✅ APK build complete');
    } catch (error) {
      throw new Error(`❌ Gradle build failed: ${(error as Error).message}`);
    }
  }

  async launchApp(freshInstall = false): Promise<void> {
    const device = this.getDevice();
    const pkg = ANDROID_APP_CONFIG.packageName;
    const activity = ANDROID_APP_CONFIG.activityName;

    if (freshInstall) {
      // Build from scratch, then uninstall old version and install the new APK
      await this.buildApk();
      await this.uninstallApp(pkg);
      await this.installApp(undefined, pkg);
    } else {
      // Install from the pre-built APK at the configured path
      const installed = await this.isAppInstalled(pkg);
      if (!installed) {
        console.log('⚠️ App not installed, installing from pre-built APK...');
        await this.installApp(undefined, pkg);
      }
    }

    console.log(`🚀 Launching app: ${pkg}`);
    await device.shell(`am force-stop ${pkg}`);
    await this.wait(1000);
    await device.shell(`am start -n ${pkg}/${activity}`);
    console.log(`✅ App launched: ${ANDROID_APP_CONFIG.displayName}`);
    await this.wait(ANDROID_TIMEOUTS.appLaunch);
  }

  async getPage(): Promise<Page> {
    const device = this.getDevice();
    const pkg = ANDROID_APP_CONFIG.packageName;

    console.log(`🔄 Waiting for WebView in: ${pkg}`);
    const webview = await device.webView({ pkg }, { timeout: ANDROID_TIMEOUTS.webview });
    this.webviewPage = await webview.page();
    console.log('✅ WebView page acquired');
    return this.webviewPage;
  }

  /** Alias for getPage() — backward compat with Android helpers */
  async getWebViewPage(): Promise<Page> {
    return this.getPage();
  }

  /** No-op on Android — WebView context is managed by Playwright */
  async switchToWebView(): Promise<void> {}

  /** Return the raw AndroidDevice */
  getDriver(): unknown {
    return this.getDevice();
  }

  getCurrentPage(): Page | null {
    return this.webviewPage;
  }

  async handleNotificationPermission(): Promise<void> {
    console.log('🔔 Checking for notification permission...');
    if (!this.device) throw new Error('Device not connected');

    await this.wait(3000);

    try {
      const hierarchy = await this.device.shell(
        'uiautomator dump /sdcard/window_dump.xml && cat /sdcard/window_dump.xml'
      );
      const hierarchyStr = hierarchy.toString();

      if (
        hierarchyStr.includes('com.google.android.permissioncontroller') ||
        hierarchyStr.includes('com.android.permissioncontroller')
      ) {
        console.log('✅ Permission dialog detected');
        try {
          await this.device.shell('input tap 810 1955');
          console.log('✅ Tapped Allow button (coordinate-based)');
          await this.wait(2000);
          return;
        } catch {
          await this.device.shell('input keyevent 61 && input keyevent 66');
          console.log('✅ Used keyevent to grant permission');
          await this.wait(2000);
          return;
        }
      }
    } catch {
      console.log('⚠️ Could not check for permission dialog');
    }

    console.log('ℹ️ No notification popup detected or already granted');
  }

  async close(): Promise<void> {
    await this.cleanupAdbReverse();
    if (this.device) {
      console.log('🧹 Closing device connection...');
      await this.device.close();
      this.device = null;
      this.webviewPage = null;
      console.log('✅ Device connection closed');
    }
  }

  isConnected(): boolean {
    return this.device !== null;
  }

  async wait(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async shell(command: string): Promise<string> {
    const result = await this.getDevice().shell(command);
    return result.toString();
  }

  /** IDeviceManager cross-platform alias for shell() */
  async runShellCommand(command: string): Promise<string> {
    return this.shell(command);
  }

  async screenshot(path: string): Promise<Buffer> {
    return this.getDevice().screenshot({ path });
  }

  /**
   * Start background monitor to keep device awake during long test runs.
   * Returns a stop function.
   */
  startKeepAwakeMonitor(): () => void {
    console.log('🔄 Starting background device keep-awake monitor...');
    const refreshInterval = 120000; // 2 minutes
    const adbCheckInterval = 60000; // 1 minute
    let isMonitoring = true;
    let lastAdbCheck = Date.now();

    const refreshKeepAwake = async () => {
      while (isMonitoring && this.device) {
        try {
          await this.device.shell('settings put system screen_off_timeout 1800000').catch(() => {});
          await this.device.shell('svc power stayon true').catch(() => {});
        } catch (error) {
          console.warn('⚠️ Failed to refresh keep-awake:', error);
        }

        // Periodic ADB health check — reconnect if the server dropped
        if (Date.now() - lastAdbCheck >= adbCheckInterval) {
          lastAdbCheck = Date.now();
          try {
            execSync('adb get-state', { timeout: 5000, stdio: 'ignore' });
          } catch {
            console.warn('⚠️ ADB health check failed — attempting reconnect...');
            try {
              execSync('adb reconnect', { timeout: 8000, stdio: 'pipe' });
              console.log('✅ ADB reconnect issued');
            } catch (reconnectErr) {
              console.warn('⚠️ ADB reconnect failed:', reconnectErr);
              try {
                execSync('adb kill-server && adb start-server', { timeout: 10000, stdio: 'pipe', shell: true });
                console.log('✅ ADB server restarted');
              } catch (restartErr) {
                console.warn('⚠️ ADB server restart failed:', restartErr);
              }
            }
          }
        }

        await new Promise((resolve) => setTimeout(resolve, refreshInterval));
      }
    };

    refreshKeepAwake().catch((error) => {
      console.error('❌ Keep-awake monitor error:', error);
    });

    return () => {
      console.log('🛑 Stopping device keep-awake monitor...');
      isMonitoring = false;
    };
  }
}

// Singleton instance
export const androidDeviceManager = new AndroidDeviceManager();
export default androidDeviceManager;

// ── Global error handlers ──────────────────────────────────────────────────
// Prevent ADB ETIMEDOUT / connection errors from crashing the Playwright worker.
// Playwright will still report the test failure through its own error handling.
process.on('uncaughtException', (error) => {
  console.error('❌ Uncaught exception:', error);
  // Do NOT call process.exit() — that kills the worker and suppresses proper error reporting.
});

process.on('unhandledRejection', (reason) => {
  console.error('❌ Unhandled rejection:', reason);
  // Same — let Playwright handle teardown gracefully.
});
