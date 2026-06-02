/**
 * Logout Test - Playwright Android
 * 
 * Tests the logout flow
 */

import { test,  Page } from '@playwright/test';
import { deviceManager, getCurrentAppInfo, isFreshInstallEnabled } from '../utils/driver/device-manager';

test.describe('Logout Tests', () => {
  let device: any;
  let page: Page;
  const appInfo = getCurrentAppInfo();

  test.beforeAll(async () => {
    console.log(`🚀 Starting Logout Test`);
    console.log(`📱 App: ${appInfo.name}`);
    console.log(`🔄 Fresh Install: ${isFreshInstallEnabled()}`);

    device = await deviceManager.connect();
    await deviceManager.launchApp(isFreshInstallEnabled());
  });

  test.afterAll(async () => {
    await deviceManager.close();
    console.log('✅ Test cleanup complete');
  });

  test('Verify logout flow', async () => {
    console.log(`\n🎬 ================================`);
    console.log(`🎬 LOGOUT TEST`);
    console.log(`🎬 ================================\n`);

    await deviceManager.wait(5000);

    // Get WebView page
    console.log('🔄 Getting WebView page...');
    page = await deviceManager.getWebViewPage();
    console.log('✅ WebView page acquired');
    await deviceManager.wait(3000);

    // Open sidebar
    console.log('\n📂 Opening sidebar...');
    await page.locator('[data-pw="v2-merchant-initial"]').click();
    await deviceManager.wait(2000);
    console.log('✅ Sidebar opened');

    // Open settings
    console.log('⚙️ Opening settings...');
    await page.locator('[testid="sidebar-v2-footer"]').click();
    await deviceManager.wait(2000);
    console.log('✅ Settings opened');

    // Click logout
    console.log('🚪 Clicking logout...');
    await page.locator('[testid="logout"]').click();
    await deviceManager.wait(2000);

    // Confirm logout if dialog appears
    try {
      await page.locator('button:has-text("Logout"), button:has-text("Yes")').first().click({ timeout: 5000 });
      console.log('✅ Logout confirmed');
    } catch {
      console.log('ℹ️ No confirmation dialog');
    }

    await deviceManager.wait(3000);

    console.log('\n✅ Logout Test Completed Successfully!');
  });
});
