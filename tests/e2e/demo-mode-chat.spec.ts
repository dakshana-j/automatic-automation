/**
 * Demo Mode Chat Test - Playwright Android
 * 
 * Tests chat prompts in demo mode (logged out state) without login
 * Validates AI responses for various business queries using keywords and regex patterns
 */

import { test, expect,  Page } from '@playwright/test';
import { deviceManager, getCurrentAppInfo, isFreshInstallEnabled } from '../utils/driver/device-manager';
import { wait } from '../utils/element-helpers';
import {
  DEMO_MODE_PROMPTS,
  executeAllDemoPrompts,
  printDemoTestSummary
} from '../utils/playwright-helpers/demo-mode-chat';
import { validateDemoModeUI } from '../sanity/helpers/demo-mode-ui-elements';

test.describe('Demo Mode Chat Tests (No Login)', () => {
  let device: any;
  let page: Page;
  const appInfo = getCurrentAppInfo();

  test.beforeAll(async () => {
    console.log(`\n${'='.repeat(60)}`);
    console.log(`🚀 Starting Demo Mode Chat Test`);
    console.log(`${'='.repeat(60)}`);

    device = await deviceManager.connect();
    await deviceManager.launchApp(isFreshInstallEnabled());
  });

  test.afterAll(async () => {
    await deviceManager.close();
    console.log('✅ Test cleanup complete');
  });

  test('Demo Mode Chat - All Prompts Validation', async () => {
    test.setTimeout(600000); // 10 minutes timeout

    console.log(`\n${'='.repeat(60)}`);
    console.log(`🎬 DEMO MODE CHAT TEST - ${DEMO_MODE_PROMPTS.length} PROMPTS`);
    console.log(`${'='.repeat(60)}\n`);

    // Wait for app to load
    await wait(5000);

    // Handle notification permission popup
    await deviceManager.handleNotificationPermission();

    // Get WebView page
    console.log('🔄 Getting WebView page...');
    page = await deviceManager.getWebViewPage();
    if (!page) {
      throw new Error('Failed to get WebView page');
    }
    console.log('✅ WebView page acquired');
    await wait(3000);

    // Verify demo mode (not logged in)
    // await validateDemoModeUI(page);

    // Execute all prompt tests
    const results = await executeAllDemoPrompts(page);

    // Print summary
    const { passedCount, failedCount } = printDemoTestSummary(results);

    // Assert ALL prompts must pass (100% pass rate required)
    if (failedCount > 0) {
      const failedPrompts = results.filter(r => !r.passed).map(r => `"${r.prompt}" - ${r.reason}`);
      throw new Error(`${failedCount} prompt(s) failed:\n${failedPrompts.join('\n')}`);
    }
    expect(failedCount).toBe(0);

    console.log(`\n${'='.repeat(60)}`);
    console.log(`✅ DEMO MODE CHAT TEST COMPLETED - ALL ${passedCount} PROMPTS PASSED`);
    console.log(`${'='.repeat(60)}\n`);
  });
});

