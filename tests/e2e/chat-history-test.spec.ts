/**
 * Chat History Validation Test - Playwright Android
 */

import { test, expect,  Page } from '@playwright/test';
import { deviceManager, getCurrentAppInfo, isFreshInstallEnabled } from '../utils/driver/device-manager';
import { runLoginFlow } from '../utils/playwright-helpers/login-screen';
import {
  enterChatMode,
  sendMultipleChatPrompts,
  exitChatMode,
  verifyChatHistory
} from '../utils/playwright-helpers/chat-history';

// Test phone number
const TEST_PHONE_NUMBER = process.env.TEST_PHONE_NUMBER || '9876543210';

test.describe('Chat History Tests', () => {
  let device: any;
  let page: Page;
  const appInfo = getCurrentAppInfo();

  test.beforeAll(async () => {
    console.log(`🚀 Starting Chat History Test`);
    console.log(`📱 App: ${appInfo.name}`);
    console.log(`🔄 Fresh Install: ${isFreshInstallEnabled()}`);

    device = await deviceManager.connect();
    await deviceManager.launchApp(isFreshInstallEnabled());
  });

  test.afterAll(async () => {
    await deviceManager.close();
    console.log('✅ Test cleanup complete');
  });

  test('Verify chat history after multiple prompts', async () => {
    console.log(`\n🎬 ===== CHAT HISTORY VALIDATION TEST =====`);

    await deviceManager.wait(5000);

    // Get WebView page
    console.log('🔄 Getting WebView page...');
    page = await deviceManager.getWebViewPage();
    console.log('✅ WebView page acquired');
    await deviceManager.wait(3000);

    // Login Flow
    await runLoginFlow(page, device, TEST_PHONE_NUMBER);

    // Check Home Screen Loaded (by sidebar toggle visibility)
    await expect(page.locator('[data-pw="v2-merchant-initial"]')).toBeVisible();
    console.log('✅ Home screen loaded');

    // Run Chat History Test Logic
    const firstChatPrompts = ["Hi", "what are the active offers", "Todays gmv value"];
    const secondPrompts = ["What is my Average order value?", "Show me today's revenue"];

    // SESSION 1
    console.log('\n--- Session 1 ---');
    await enterChatMode(page, device);
    await sendMultipleChatPrompts(device, secondPrompts);
    await exitChatMode(page, device);

    // Verify New History
    console.log('\n--- Verifying Session 2 History ---');
    await page.locator('[data-pw="v2-merchant-initial"]').click();

    await verifyChatHistory(page, device, firstChatPrompts);

    // Close sidebar
    await page.locator('[data-pw="sidebar-v2-toggle"]').click();
    await deviceManager.wait(1000);

    // SESSION 2
    console.log('\n--- Session 2 ---');
    await enterChatMode(page, device);
    await sendMultipleChatPrompts(device, secondPrompts);
    await exitChatMode(page, device);

    // Verify History Again
    console.log('\n--- Verifying Session 2 History ---');
    await page.locator('[data-pw="v2-merchant-initial"]').click();
    await deviceManager.wait(2000);

    await verifyChatHistory(page, device, secondPrompts);

    console.log('\n✅ Chat History Test Completed Successfully!');
  });
});