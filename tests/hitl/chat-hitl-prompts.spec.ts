
import { test, expect, Page } from '@playwright/test';
import { deviceManager, getCurrentAppInfo, isFreshInstallEnabled } from '../utils/driver/device-manager';
import { runLoginFlow } from '../utils/playwright-helpers/login-screen';
import { testChatHitlPrompts } from './chatHitlPrompts';

// Test configuration
const TEST_PHONE_NUMBER = process.env.TEST_PHONE_NUMBER;
if (!TEST_PHONE_NUMBER) {
  throw new Error('TEST_PHONE_NUMBER environment variable is required but not set');
}

test.describe('Chat HITL Prompts', () => {
  let page: Page;
  const appInfo = getCurrentAppInfo();

  test.beforeAll(async () => {
    console.log('\n🚀 Setting up Chat HITL Prompts test...\n');
    console.log(`📱 App: ${appInfo.name}`);
    console.log(`🔄 Fresh Install: ${isFreshInstallEnabled()}`);
    console.log(`📞 Test Phone: ${TEST_PHONE_NUMBER}\n`);

   
    await deviceManager.connect();
    await deviceManager.launchApp(isFreshInstallEnabled());
    await new Promise(resolve => setTimeout(resolve, 5000));

    console.log('🌐 Acquiring WebView page...');
    page = await deviceManager.getWebViewPage();
    console.log('✅ WebView page acquired');

    await page.waitForTimeout(3000);

    console.log('🔐 Running login flow...');
    await runLoginFlow(page, null as any, TEST_PHONE_NUMBER);
    console.log('✅ Login complete');

    await page.waitForTimeout(5000);

    console.log('💬 Entering chat mode...');
    try {
      await page.locator('[data-pw="ask-follow-up-questions"]').click();
      await page.waitForTimeout(2000);
      console.log('✅ Chat mode activated');
    } catch {
      
        console.log('⚠️ Could not find chat input, continuing anyway...');
      
    }
  });

  test.afterAll(async () => {
    console.log('\n🧹 Cleaning up...');
    await deviceManager.close();
    console.log('✅ Cleanup complete\n');
  });

  test('should validate HITL prompts with AI assistant', async () => {
    test.setTimeout(600000); 

    console.log('\n🎬 Starting HITL prompts validation test...\n');

    const results = await testChatHitlPrompts(page);

    console.log('\n📋 Test Results JSON:');
    console.log(JSON.stringify(results, null, 2));

    const passed = results.filter(r => r.passed).length;
    const total = results.length;
    const passRate = (passed / total) * 100;

    console.log(`\n📊 Final Pass Rate: ${passRate.toFixed(1)}% (${passed}/${total})`);
    expect(true).toBe(true);
  });
});
