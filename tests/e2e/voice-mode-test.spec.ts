// Voice Mode Test
/**
 * Voice Mode Test - Playwright Android
 */

import { test, expect,  Page } from '@playwright/test';
import { deviceManager, getCurrentAppInfo, isFreshInstallEnabled } from '../utils/driver/device-manager';
import { runLoginFlow } from '../utils/playwright-helpers/login-screen';
import { runVoiceModeTest } from '../utils/playwright-helpers/voice-mode';

const TEST_PHONE_NUMBER = process.env.TEST_PHONE_NUMBER || '9876543210';

test.describe('Voice Mode Tests', () => {
  let device: any;
  let page: Page;
  const appInfo = getCurrentAppInfo();

  test.beforeAll(async () => {
    console.log(`🚀 Starting Voice Mode Test`);
    console.log(`📱 App: ${appInfo.name}`);
    console.log(`🔄 Fresh Install: ${isFreshInstallEnabled()}`);

    device = await deviceManager.connect();
    await deviceManager.launchApp(isFreshInstallEnabled());
  });

  test.afterAll(async () => {
    await deviceManager.close();
    console.log('✅ Test cleanup complete');
  });

  test('Verify Voice Mode functionality', async () => {
    console.log(`\n🎬 ===== VOICE MODE TEST =====`);

    await deviceManager.wait(5000);

    // Get WebView page
    console.log('🔄 Getting WebView page...');
    page = await deviceManager.getWebViewPage();
    console.log('✅ WebView page acquired');
    await deviceManager.wait(3000);

    // Login Flow
    await runLoginFlow(page, device, TEST_PHONE_NUMBER);

    // Check Home Screen Loaded
    await expect(page.locator('[data-pw="v2-merchant-initial"]')).toBeVisible({ timeout: 10000 });
    console.log('✅ Home screen loaded');

    // Run Voice Mode Test
    await runVoiceModeTest(page, device);

    console.log('\n✅ Voice Mode Test Completed Successfully!');
  });
});
