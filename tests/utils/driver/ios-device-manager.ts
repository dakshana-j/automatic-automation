/**
 * IOSDeviceManager
 *
 * Wraps Appium + WebdriverIO to implement IDeviceManager.
 * Connects to a real device or simulator, switches to the WebView context,
 * and wraps the driver in a Playwright-Page-compatible proxy so all sanity
 * helpers can be written once against Page.
 */

import { remote, Browser } from 'webdriverio';
import { execSync, spawn } from 'child_process';
import * as path from 'path';
import type { IDeviceManager } from './i-device-manager.js';
import {
  IOS_APP_CONFIG,
  IOS_TIMEOUTS,
  APP_FLAVOR,
  isFreshInstallEnabled,
} from '../../config/app.config.js';
import { ensureAppInstalled } from './ios-app-installer.js';
import type { Page } from '@playwright/test';

// ── WebdriverIO → Playwright Page adapter ────────────────────────────────
// Sanity helpers call page.locator(sel).click(), page.waitForSelector(sel),
// page.waitForTimeout(ms), etc. We proxy the most-used subset.

// Wraps an already-resolved WebdriverIO element (or a lazy getter) with the
// same locator interface used by the page proxy. Used by first() / nth() so
// they don't re-query by selector with XPath indexing (which breaks CSS).
function wrapElement(
  el: () => Promise<WebdriverIO.Element>,
  _selector: string,
  driver: Browser,
) {
  const resolve = async () => {
    const e = await el();
    if (!e) throw new Error(`Element not found for selector: ${_selector}`);
    return e;
  };
  return {
    click: async () => (await resolve()).click(),
    fill: async (value: string) => {
      const e = await resolve();
      await e.clearValue();
      await e.setValue(value);
    },
    type: async (value: string) => (await resolve()).addValue(value),
    isVisible: async () => {
      try { return await (await el()).isDisplayed(); } catch { return false; }
    },
    isHidden: async () => {
      try { return !(await (await el()).isDisplayed()); } catch { return true; }
    },
    innerText: async () => (await resolve()).getText(),
    textContent: async () => (await resolve()).getText(),
    getAttribute: async (attr: string) => (await resolve()).getAttribute(attr),
    waitFor: async (opts?: { state?: string; timeout?: number }) => {
      const timeout = opts?.timeout ?? 10000;
      if (opts?.state === 'hidden') {
        await (await resolve()).waitForDisplayed({ timeout, reverse: true });
      } else {
        await (await resolve()).waitForDisplayed({ timeout });
      }
    },
    // first/nth on an already-indexed element just returns itself
    first: () => wrapElement(el, _selector, driver),
    nth: (_i: number) => wrapElement(el, _selector, driver),
    count: async () => 1,
  };
}

function wrapDriverAsPage(driver: Browser): Page {
  const page = {
    // Core locator API
    locator: (selector: string) => {
      const el = () => driver.$(selector);
      return {
        click: async () => (await el()).click(),
        fill: async (value: string) => {
          const e = await el();
          await e.clearValue();
          await e.setValue(value);
        },
        type: async (value: string) => (await el()).addValue(value),
        isVisible: async () => {
          try { return await (await el()).isDisplayed(); } catch { return false; }
        },
        isHidden: async () => {
          try { return !(await (await el()).isDisplayed()); } catch { return true; }
        },
        innerText: async () => (await el()).getText(),
        textContent: async () => (await el()).getText(),
        getAttribute: async (attr: string) => (await el()).getAttribute(attr),
        waitFor: async (opts?: { state?: string; timeout?: number }) => {
          const timeout = opts?.timeout ?? 10000;
          if (opts?.state === 'hidden') {
            await (await el()).waitForDisplayed({ timeout, reverse: true });
          } else {
            await (await el()).waitForDisplayed({ timeout });
          }
        },
        first: () => {
          const el = async () => (await driver.$$(selector))[0];
          return wrapElement(el, selector, driver);
        },
        nth: (index: number) => {
          const el = async () => (await driver.$$(selector))[index];
          return wrapElement(el, selector, driver);
        },
        count: async () => (await driver.$$(selector)).length,
      };
    },
    // Alias
    $: (selector: string) => driver.$(selector),
    $$: (selector: string) => driver.$$(selector),

    // Playwright getByText compatibility — finds elements whose text contains the given string.
    // Returns a locator-like proxy backed by querySelectorAll + text filter via evaluate.
    getByText: (text: string, opts?: { exact?: boolean }) => {
      const exact = opts?.exact ?? false;
      const getEl = async (index: number) => {
        const el = await driver.execute(
          (txt: string, isExact: boolean, idx: number) => {
            const all = Array.from(document.querySelectorAll('*')).filter(e => {
              const t = (e as HTMLElement).innerText || e.textContent || '';
              return isExact ? t.trim() === txt : t.includes(txt);
            });
            // Return a unique attribute so we can re-select it
            const el = all[idx] as HTMLElement | undefined;
            if (!el) return null;
            // Tag the element with a temporary data attribute for retrieval
            const tag = `wdio-text-${Date.now()}-${idx}`;
            el.setAttribute('data-wdio-tag', tag);
            return tag;
          },
          text, exact, index,
        ) as string | null;
        if (!el) throw new Error(`Element with text "${text}" at index ${index} not found`);
        return driver.$(`[data-wdio-tag="${el}"]`);
      };
      const makeLocator = (index: number) => wrapElement(() => getEl(index), `[text="${text}"]`, driver);
      return {
        ...makeLocator(0),
        first: () => makeLocator(0),
        nth: (i: number) => makeLocator(i),
        count: async () => {
          const count = await driver.execute(
            (txt: string, isExact: boolean) => {
              return Array.from(document.querySelectorAll('*')).filter(e => {
                const t = (e as HTMLElement).innerText || e.textContent || '';
                return isExact ? t.trim() === txt : t.includes(txt);
              }).length;
            },
            text, exact,
          ) as number;
          return count;
        },
      };
    },

    // Playwright waitForSelector / waitForTimeout compatibility
    waitForSelector: async (selector: string, opts?: { timeout?: number; state?: string }) => {
      const timeout = opts?.timeout ?? 10000;
      const element = await driver.$(selector);
      if (opts?.state === 'hidden') {
        await element.waitForDisplayed({ timeout, reverse: true });
      } else {
        await element.waitForDisplayed({ timeout });
      }
      return element;
    },
    waitForTimeout: async (ms: number) => {
      await new Promise((resolve) => setTimeout(resolve, ms));
    },
    waitForLoadState: async () => {
      await new Promise((resolve) => setTimeout(resolve, 2000));
    },
    // Evaluate JS in the WebView
    evaluate: async (fn: ((...innerArgs: unknown[]) => unknown) | string, ...args: unknown[]) => {
      if (typeof fn === 'string') {
        return driver.execute(fn);
      }
      return driver.execute(fn, ...args);
    },
    // Screenshot
    screenshot: async () => {
      return Buffer.from(await driver.takeScreenshot(), 'base64');
    },
    // Keyboard
    keyboard: {
      press: async (key: string) => driver.keys(key),
      type: async (text: string) => driver.keys(text.split('')),
    },
    // URL
    url: async () => driver.getUrl(),
    goto: async (url: string) => driver.url(url),
  } as unknown as Page;

  return page;
}

// ── Device config resolution ─────────────────────────────────────────────

export type IOSDeviceType = 'real' | 'simulator';

function resolveDeviceConfig() {
  const DEVICE_TYPE = process.env.DEVICE_TYPE;
  if (!DEVICE_TYPE) {
    throw new Error('Missing required .env variable: DEVICE_TYPE (must be "real" or "simulator")');
  }

  const isRealDevice = DEVICE_TYPE === 'real';

  if (isRealDevice) {
    const udidEnv = process.env.REAL_DEVICE_UDID;

    // Auto-detect if not set or set to "auto"
    if (!udidEnv || udidEnv === 'auto') {
      try {
        execSync('which idevice_id', { stdio: 'pipe' });
        const udid = execSync('idevice_id -l 2>/dev/null | head -1', { encoding: 'utf-8' }).trim();
        if (!udid) throw new Error('No iOS device connected');

        let name = 'iPhone';
        let version = '18.0';
        try { name = execSync(`ideviceinfo -u "${udid}" -k DeviceName 2>/dev/null`, { encoding: 'utf-8' }).trim(); } catch {}
        try { version = execSync(`ideviceinfo -u "${udid}" -k ProductVersion 2>/dev/null`, { encoding: 'utf-8' }).trim(); } catch {}

        return { isRealDevice: true, udid, name, version };
      } catch {
        throw new Error('❌ No iOS device connected. Connect iPhone via USB and unlock it.');
      }
    }

    const name = process.env.REAL_DEVICE_NAME || 'iPhone';
    const version = process.env.REAL_DEVICE_VERSION || '18.0';
    return { isRealDevice: true, udid: udidEnv, name, version };
  }

  // Simulator
  if (!process.env.SIMULATOR_NAME || !process.env.SIMULATOR_VERSION || !process.env.SIMULATOR_UDID) {
    throw new Error('Missing required .env variables: SIMULATOR_NAME, SIMULATOR_VERSION, SIMULATOR_UDID');
  }

  return {
    isRealDevice: false,
    udid: process.env.SIMULATOR_UDID,
    name: process.env.SIMULATOR_NAME,
    version: process.env.SIMULATOR_VERSION,
  };
}

// ── IOSDeviceManager class ───────────────────────────────────────────────

export class IOSDeviceManager implements IDeviceManager {
  private driver: Browser | null = null;
  private page: Page | null = null;
  private currentContext: string = 'NATIVE_APP';

  async connect(): Promise<Browser> {
    const deviceConfig = resolveDeviceConfig();

    if (!process.env.APPIUM_HOST || !process.env.APPIUM_PORT) {
      throw new Error('Missing required .env variables: APPIUM_HOST, APPIUM_PORT');
    }

    console.log('\n📱 Connecting to device via Appium...');
    console.log(`   Device Type: ${deviceConfig.isRealDevice ? 'REAL' : 'SIMULATOR'}`);
    console.log(`   Device: ${deviceConfig.name}`);
    console.log(`   UDID: ${deviceConfig.udid}`);
    console.log(`   iOS Version: ${deviceConfig.version}`);
    console.log(`   Bundle ID: ${IOS_APP_CONFIG.bundleId}`);

    const capabilities: Record<string, unknown> = {
      platformName: 'iOS',
      'appium:automationName': 'XCUITest',
      'appium:deviceName': deviceConfig.name,
      'appium:platformVersion': deviceConfig.version,
      'appium:udid': deviceConfig.udid,
      'appium:bundleId': IOS_APP_CONFIG.bundleId,
      'appium:webviewConnectTimeout': IOS_TIMEOUTS.webview,
      'appium:newCommandTimeout': 300,
      'appium:includeSafariInWebviews': true,
      'appium:fullContextList': true,
      'appium:wdaLaunchTimeout': IOS_TIMEOUTS.wda,
      'appium:wdaConnectionTimeout': IOS_TIMEOUTS.wda,
    };

    if (deviceConfig.isRealDevice) {
      if (process.env.XCODE_ORG_ID) capabilities['appium:xcodeOrgId'] = process.env.XCODE_ORG_ID;
      if (process.env.XCODE_SIGNING_ID) capabilities['appium:xcodeSigningId'] = process.env.XCODE_SIGNING_ID;
      capabilities['appium:webviewConnectRetries'] = 10;
      // Reuse an already-running WDA process instead of rebuilding it each time.
      // Reduces reconnect time and avoids Code=41 auth errors after brief disconnects.
      // Set USE_PREBUILT_WDA=false in .env to force a fresh WDA build.
      if (process.env.USE_PREBUILT_WDA !== 'false') {
        capabilities['appium:usePrebuiltWDA'] = true;
      }
    } else {
      // Simulator: pass .app path so Appium installs and launches automatically
      if (IOS_APP_CONFIG.appPath) {
        capabilities['appium:app'] = IOS_APP_CONFIG.appPath;
      }
      capabilities['appium:simulatorStartupTimeout'] = 120000;
    }

    const WDA_RETRY_ATTEMPTS = 3;
    const WDA_RETRY_DELAY_MS = 5000;

    for (let attempt = 1; attempt <= WDA_RETRY_ATTEMPTS; attempt++) {
      try {
        this.driver = await remote({
          hostname: process.env.APPIUM_HOST!,
          port: parseInt(process.env.APPIUM_PORT!, 10),
          path: '/',
          logLevel: 'warn',
          capabilities: capabilities as any,
          waitforTimeout: IOS_TIMEOUTS.default,
        });
        break; // success — exit retry loop
      } catch (err: any) {
        const isWdaAuthError =
          typeof err?.message === 'string' &&
          (err.message.includes('Code=41') || err.message.includes('Not authorized for performing UI testing'));

        if (isWdaAuthError && attempt < WDA_RETRY_ATTEMPTS) {
          console.warn(`⚠️  WDA authorization error (attempt ${attempt}/${WDA_RETRY_ATTEMPTS}). Retrying in ${WDA_RETRY_DELAY_MS / 1000}s...`);
          console.warn('   Tip: If this persists, go to Settings → General → VPN & Device Management → Trust your developer certificate, then restart Appium.');
          await new Promise(r => setTimeout(r, WDA_RETRY_DELAY_MS));
          continue;
        }
        throw err;
      }
    }

    console.log('✅ Connected to device');
    console.log('✅ App launched via Appium');
    return this.driver;
  }

  async launchApp(freshInstall = false): Promise<void> {
    // The app is launched by Appium on connect() via capabilities.
    // For real-device fresh-install flows we additionally build and install
    // the IPA from the lighthouse-ios repo before Appium attaches.
    const shouldFreshInstall = freshInstall || isFreshInstallEnabled();

    if (!shouldFreshInstall) {
      console.log('ℹ️ iOS app launch is handled by Appium on connect()');
      return;
    }

    const deviceConfig = resolveDeviceConfig();

    if (!deviceConfig.isRealDevice) {
      console.log('ℹ️ Fresh install on simulator is handled via Appium app capability — skipping IPA install');
      return;
    }

    // Resolve the lighthouse-ios workspace root (where the .xcodeproj lives)
    const cwd = process.cwd();
    const testsRoot = cwd.includes('/tests') ? path.resolve(cwd, '..') : cwd;
    const iosRepoPath =
      process.env.IOS_REPO_PATH || path.resolve(testsRoot, '../lighthouse-ios');

    const teamId = process.env.XCODE_ORG_ID || '';
    if (!teamId) {
      throw new Error(
        'XCODE_ORG_ID is required for a real-device fresh install. Add it to tests/.env.'
      );
    }

    console.log('\n📲 Fresh install requested — building and installing IPA...');
    console.log(`   iOS repo: ${iosRepoPath}`);
    console.log(`   Flavor:   ${APP_FLAVOR}`);
    console.log(`   UDID:     ${deviceConfig.udid}`);

    const result = await ensureAppInstalled(
      iosRepoPath,
      APP_FLAVOR,
      deviceConfig.udid,
      teamId,
      true /* freshInstall */
    );

    if (!result.success) {
      throw new Error(`iOS fresh install failed: ${result.message}`);
    }

    console.log(`✅ Fresh install complete: ${result.message}`);

    // After IPA install the app may be in the background or terminated.
    // Terminate + reactivate via Appium so the session sees a clean launch.
    const driver = this.getDriver();
    try {
      console.log('🔄 Terminating app after fresh install...');
      await (driver as any).terminateApp(IOS_APP_CONFIG.bundleId);
      await this.wait(2000);
      console.log('🚀 Relaunching app via Appium...');
      await driver.activateApp(IOS_APP_CONFIG.bundleId);
      // Give the app time to fully load before WebView is available
      console.log('⏳ Waiting for app to initialise (10s)...');
      await this.wait(10000);
    } catch (e) {
      console.log(`ℹ️ terminate/activate not supported — waiting 12s for app to settle: ${(e as Error).message}`);
      await this.wait(12000);
    }
  }

  async getPage(): Promise<Page> {
    const driver = this.getDriver();
    console.log('🔍 Looking for WebView context...');

    const maxAttempts = 60; // up to 60s — fresh installs need extra time
    for (let i = 1; i <= maxAttempts; i++) {
      const contexts = await driver.getContexts();
      const fullContexts = contexts as any[];

      // Each context may be a plain string OR an object { id, title, url, ... }
      // (depends on whether appium:fullContextList is true)
      const getId = (c: any): string => (typeof c === 'string' ? c : c.id ?? '');
      const getUrl = (c: any): string => (typeof c === 'string' ? '' : c.url ?? '');

      const webviews = fullContexts.filter((c) => getId(c).includes('WEBVIEW'));

      if (webviews.length > 0) {
        const oauthDomains = ['facebook.com', 'google.com', 'accounts.google', 'apple.com'];
        let targetContext = getId(webviews[0]);

        // Prefer the app's WebView over OAuth pop-ups
        if (webviews.length > 1) {
          const appWebview =
            fullContexts.find((c) => {
              const url = getUrl(c);
              return url && (url.includes('breeze.in') || url.includes('portal'));
            }) ||
            fullContexts.find((c) => {
              const url = getUrl(c);
              return !url || !oauthDomains.some((d) => url.includes(d));
            });
          if (appWebview) targetContext = getId(appWebview);
        }

        await driver.switchContext(targetContext);
        console.log(`✅ Switched to WebView: ${targetContext}`);

        this.page = wrapDriverAsPage(driver);
        return this.page;
      }

      if (i % 5 === 0) console.log(`   Still looking for WebView... (${i}s)`);
      await this.wait(1000);
    }

    throw new Error(
      `No WebView context found after ${maxAttempts} seconds. Ensure Web Inspector is ON in Settings → Safari → Advanced.`
    );
  }

  /** Alias for getPage() — backward compat */
  async getWebViewPage(): Promise<Page> {
    return this.getPage();
  }

  /** Switch to WebView context explicitly (iOS Appium) */
  async switchToWebView(): Promise<void> {
    await this.getPage();
  }

  async handleNotificationPermission(): Promise<void> {
    console.log('🔔 Checking for notification permission (iOS)...');
    const driver = this.getDriver();

    // Switch to native context to interact with the permission dialog
    try {
      await driver.switchContext('NATIVE_APP');
    } catch {
      // May already be in native context
    }

    try {
      // iOS notification permission dialog
      const allowBtn = await driver.$('~Allow');
      const exists = await allowBtn.isExisting();
      if (exists) {
        await allowBtn.click();
        console.log('✅ Tapped Allow for notification permission');
        await this.wait(2000);
        // Switch back to WebView
        await this.getPage();
        return;
      }
    } catch {
      // No permission dialog
    }

    console.log('ℹ️ No notification popup detected or already granted');

    // Ensure we're back in WebView context
    try {
      if (this.page) await this.getPage();
    } catch {
      // Ignore if already in WebView
    }
  }

  /**
   * Get available contexts (NATIVE_APP, WEBVIEW_xxx)
   */
  async getContexts(): Promise<any[]> {
    const driver = this.getDriver();
    const contexts = await driver.getContexts();
    return (contexts as any[]).map((c: any) => {
      if (typeof c === 'string') return { id: c };
      return c;
    });
  }

  /**
   * Switch to native context
   */
  async switchToNative(): Promise<void> {
    const driver = this.getDriver();
    await driver.switchContext('NATIVE_APP');
    this.currentContext = 'NATIVE_APP';
    console.log('✅ Switched to NATIVE_APP context');
  }

  /**
   * Take a screenshot and optionally save to path.
   */
  async screenshot(path?: string): Promise<Buffer> {
    const driver = this.getDriver();
    const base64 = await driver.takeScreenshot();
    const buf = Buffer.from(base64, 'base64');
    if (path) {
      const fs = await import('fs');
      fs.writeFileSync(path, buf);
    }
    return buf;
  }

  /**
   * Restart WDA, reconnect Appium session, and switch back to WebView.
   */
  async recoverWdaConnection(): Promise<Browser> {
    console.log('\n🚨 WDA connection lost - starting recovery...');
    await this.restartWda();
    await this.reconnect();
    await this.switchToWebView();
    const driver = this.getDriver();
    console.log('✅ WDA recovery complete - ready to continue\n');
    return driver;
  }

  /**
   * Restart the WDA process (xcodebuild test-without-building).
   */
  private async restartWda(): Promise<void> {
    console.log('🔄 Attempting to restart WebDriverAgent...');

    try {
      execSync('pkill -f "WebDriverAgentRunner"', { stdio: 'ignore' });
      console.log('  Killed existing WDA process');
    } catch {
      console.log('  No existing WDA process found');
    }

    await this.wait(2000);

    const projectDir = process.cwd();
    let wdaPath = '';
    const candidates = [
      `${projectDir}/node_modules/appium-webdriveragent`,
      `${projectDir}/node_modules/appium-xcuitest-driver/node_modules/appium-webdriveragent`,
    ];

    try {
      const pnpmPath = execSync(
        `find "${projectDir}/node_modules/.pnpm" -path "*/appium-webdriveragent" -type d 2>/dev/null | head -1`,
        { encoding: 'utf-8' }
      ).trim();
      if (pnpmPath) candidates.unshift(pnpmPath);
    } catch { /* ignore */ }

    for (const candidate of candidates) {
      try {
        const fs = await import('fs');
        if (fs.existsSync(`${candidate}/WebDriverAgent.xcodeproj`)) {
          wdaPath = candidate;
          break;
        }
      } catch { /* try next */ }
    }

    if (!wdaPath) {
      throw new Error('Could not find WebDriverAgent path for restart');
    }

    let teamId = process.env.XCODE_ORG_ID || '';
    let signingId = process.env.XCODE_SIGNING_ID || 'Apple Development';
    if (!teamId) {
      try {
        const envContent = execSync(`cat "${projectDir}/tests/.env"`, { encoding: 'utf-8' });
        const teamMatch = envContent.match(/^XCODE_ORG_ID=(.+)$/m);
        if (teamMatch) teamId = teamMatch[1].trim();
        const signMatch = envContent.match(/^XCODE_SIGNING_ID=(.+)$/m);
        if (signMatch) signingId = signMatch[1].trim();
      } catch { /* ignore */ }
    }

    const deviceConfig = resolveDeviceConfig();
    const udid = deviceConfig.udid;

    console.log(`  Starting WDA from: ${wdaPath}`);
    const fs = await import('fs');
    const wdaLogFd = fs.openSync('/tmp/wda-runner.log', 'w');
    const args = [
      '-project', 'WebDriverAgent.xcodeproj',
      '-scheme', 'WebDriverAgentRunner',
      '-destination', `id=${udid}`,
      '-allowProvisioningUpdates',
      `DEVELOPMENT_TEAM=${teamId}`,
      `CODE_SIGN_IDENTITY=${signingId}`,
      'test-without-building',
    ];
    const wdaProcess = spawn('xcodebuild', args, {
      cwd: wdaPath,
      detached: true,
      stdio: ['ignore', wdaLogFd, wdaLogFd],
    });
    wdaProcess.unref();
    fs.closeSync(wdaLogFd);

    console.log('  Waiting for WDA to initialize (15s)...');
    await this.wait(15000);

    try {
      const result = execSync('pgrep -f "WebDriverAgentRunner"', { encoding: 'utf-8' }).trim();
      if (result) {
        console.log(`  ✅ WDA process running (PID: ${result.split('\n')[0]})`);
      } else {
        throw new Error('WDA process not found after restart');
      }
    } catch {
      throw new Error('WDA failed to restart - process not found');
    }
  }

  /**
   * Reconnect Appium session (creates a new session).
   */
  private async reconnect(): Promise<Browser> {
    console.log('🔄 Reconnecting to device...');

    if (this.driver) {
      try { await this.driver.deleteSession(); } catch { /* session may already be dead */ }
      this.driver = null;
    }

    const deviceConfig = resolveDeviceConfig();
    const capabilities: Record<string, unknown> = {
      platformName: 'iOS',
      'appium:automationName': 'XCUITest',
      'appium:deviceName': deviceConfig.name,
      'appium:platformVersion': deviceConfig.version,
      'appium:udid': deviceConfig.udid,
      'appium:bundleId': IOS_APP_CONFIG.bundleId,
      'appium:webviewConnectTimeout': IOS_TIMEOUTS.webview,
      'appium:newCommandTimeout': 300,
      'appium:includeSafariInWebviews': true,
      'appium:fullContextList': true,
      'appium:wdaLaunchTimeout': IOS_TIMEOUTS.wda,
      'appium:wdaConnectionTimeout': IOS_TIMEOUTS.wda,
    };

    if (deviceConfig.isRealDevice) {
      if (process.env.XCODE_ORG_ID) capabilities['appium:xcodeOrgId'] = process.env.XCODE_ORG_ID;
      if (process.env.XCODE_SIGNING_ID) capabilities['appium:xcodeSigningId'] = process.env.XCODE_SIGNING_ID;
      capabilities['appium:webviewConnectRetries'] = 10;
    }

    this.driver = await remote({
      hostname: process.env.APPIUM_HOST!,
      port: parseInt(process.env.APPIUM_PORT!, 10),
      path: '/',
      logLevel: 'warn',
      capabilities: capabilities as any,
      waitforTimeout: IOS_TIMEOUTS.default,
    });

    console.log('✅ Reconnected to device');
    return this.driver;
  }

  /** Return the raw WebdriverIO Browser */
  getDriver(): Browser {
    if (!this.driver) throw new Error('Driver not initialized. Call connect() first.');
    return this.driver;
  }

  async close(): Promise<void> {
    if (this.driver) {
      await this.driver.deleteSession();
      this.driver = null;
      this.page = null;
      console.log('✅ iOS session closed');
    }
  }

  isConnected(): boolean {
    return this.driver !== null;
  }

  /**
   * iOS has no ADB shell equivalent — this is a no-op that returns an empty string.
   * Android-only shell commands in tests should be guarded with isAndroid.
   */
  async runShellCommand(_command: string): Promise<string> {
    console.log(`ℹ️ runShellCommand is a no-op on iOS (command: ${_command})`);
    return '';
  }

  async wait(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

// Singleton instance
export const iosDeviceManager = new IOSDeviceManager();
export default iosDeviceManager;

// Process cleanup handlers
const cleanupHandler = () => {
  console.log('\n🧹 Cleaning up before exit...');
};

process.on('SIGINT', () => { cleanupHandler(); process.exit(0); });
process.on('SIGTERM', () => { cleanupHandler(); process.exit(0); });
process.on('uncaughtException', (error) => {
  // Log but do NOT exit — Playwright manages the worker lifecycle.
  // Calling process.exit() here kills the worker and suppresses proper error reporting.
  console.error('❌ Uncaught exception:', error);
  cleanupHandler();
});
process.on('unhandledRejection', (reason) => {
  // Log but do NOT exit — let Playwright propagate the rejection normally.
  console.error('❌ Unhandled rejection:', reason);
  cleanupHandler();
});
