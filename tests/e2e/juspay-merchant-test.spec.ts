/**
 * Juspay Merchant Test - Playwright Android
 */

import { test, expect,  Page } from '@playwright/test';
import { deviceManager, getCurrentAppInfo, isFreshInstallEnabled } from '../utils/driver/device-manager';
import { runLoginFlow } from '../utils/playwright-helpers/login-screen';
import { navigateToMerchantSettings } from '../utils/playwright-helpers/juspay-ui';

const TEST_PHONE_NUMBER = process.env.TEST_PHONE_NUMBER || '8100091562';

test.describe('Juspay Merchant Tests', () => {
  let device: any;
  let page: Page;
  const appInfo = getCurrentAppInfo();

  test.beforeAll(async () => {
    console.log(`🚀 Starting Juspay Merchant Test`);
    console.log(`📱 App: ${appInfo.name}`);
    console.log(`🔄 Fresh Install: ${isFreshInstallEnabled()}`);

    device = await deviceManager.connect();
    await deviceManager.launchApp(isFreshInstallEnabled());
  });

  test.afterAll(async () => {
    await deviceManager.close();
    console.log('✅ Test cleanup complete');
  });

  test('Navigate to merchant settings', async () => {
    console.log(`\n🎬 ===== JUSPAY MERCHANT TEST =====`);

    await deviceManager.wait(5000);

    // Get WebView page
    console.log('🔄 Getting WebView page...');
    page = await deviceManager.getWebViewPage();
    console.log('✅ WebView page acquired');
    await deviceManager.wait(2000);

    // Handle potential notification popup (Native)
    await deviceManager.handleNotificationPermission();

    // Login Flow
    await runLoginFlow(page, device, TEST_PHONE_NUMBER);

    // Check Home Screen Loaded
    await expect(page.locator('[data-pw="v2-merchant-initial"]')).toBeVisible({ timeout: 10000 });
    console.log('✅ Home screen loaded');

    // Navigate to Merchant Settings
    await navigateToMerchantSettings(page, device);

    console.log('\n✅ Juspay Merchant Settings Test Completed Successfully!');
  });
});
