/**
 * Visual Regression Test - Playwright Android
 */

import { test, expect,  Page } from '@playwright/test';
import { deviceManager, getCurrentAppInfo, isFreshInstallEnabled } from '../utils/driver/device-manager';
import { runLoginFlow } from '../utils/playwright-helpers/login-screen';

const TEST_PHONE_NUMBER = process.env.TEST_PHONE_NUMBER || '8583021946';

test.describe('Visual Regression Tests', () => {
  let device: any;
  let page: Page;
  const appInfo = getCurrentAppInfo();

  test.beforeAll(async () => {
    console.log(`🚀 Starting Visual Regression Test`);
    console.log(`📱 App: ${appInfo.name}`);
    console.log(`🔄 Fresh Install: ${isFreshInstallEnabled()}`);
    device = await deviceManager.connect();
    await deviceManager.launchApp(isFreshInstallEnabled());
  });

  test.afterAll(async () => {
    await deviceManager.close();
  });

  test('Home Screen Visual Regression', async () => {
    console.log(`\n🎬 ===== VISUAL REGRESSION TEST =====`);
    await deviceManager.wait(5000);

    page = await deviceManager.getWebViewPage();
    await runLoginFlow(page, device, TEST_PHONE_NUMBER);

    // Check Home Screen
    const homeToggle = page.locator('[data-pw="v2-merchant-initial"]');
    await expect(homeToggle).toBeVisible({ timeout: 10000 });

    console.log('📸 Capturing screenshot for comparison...');
    await deviceManager.wait(2000); // Stabilize UI

    // Option 1: WebView screenshot
    // This compares the rendered HTML content
    await expect(page).toHaveScreenshot('home-screen-webview.png', { maxDiffPixelRatio: 0.1 });
    console.log('✅ WebView Screenshot matched');

    // Option 2: Full Device Screenshot
    // This captures status bars etc which might be flaky, but gives full picture
    const screenshotBuffer = await device.screenshot();
    expect(screenshotBuffer).toMatchSnapshot('home-screen-native.png', { maxDiffPixelRatio: 0.1 });
    console.log('✅ Native Screenshot matched');

    console.log('\n✅ Visual Regression Test Completed!');
  });
});
