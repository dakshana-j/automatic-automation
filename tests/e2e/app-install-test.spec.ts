/**
 * Fresh Install Demo Mode Test - Playwright Android
 * 
 * This test ALWAYS performs a fresh installation and verifies the first UI is demo mode.
 * This ensures the app starts in the correct initial state.
 * 
 * Run Order: FIRST TEST in the sequence
 */

import { test, expect,  Page } from '@playwright/test';
import { deviceManager, getCurrentAppInfo } from '../utils/driver/device-manager';

test.describe('Fresh Install & Demo Mode Verification', () => {
  let device: any;
  let page: Page;
  const appInfo = getCurrentAppInfo();

  test.beforeAll(async () => {
    console.log(`🚀 Starting Fresh Install & Demo Mode Test`);
    console.log(`📱 App: ${appInfo.name}`);
    console.log(`🔄 Fresh Install: ALWAYS (forced for this test)`);

    device = await deviceManager.connect();
    
    // ALWAYS perform fresh install for this test
    await deviceManager.launchApp(true);
  });

  test.afterAll(async () => {
    await deviceManager.close();
    console.log('✅ Test cleanup complete');
  });

  test('Fresh install shows demo mode as first UI', async () => {
    console.log(`\n🎬 ================================`);
    console.log(`🎬 FRESH INSTALL VERIFICATION`);
    console.log(`🎬 ================================\n`);

    console.log('⏱️  Waiting for app to initialize...');
    await deviceManager.wait(5000);

    // Get WebView page
    console.log('🔄 Getting WebView page...');
    page = await deviceManager.getWebViewPage();
    console.log('✅ WebView page acquired');
    
    await deviceManager.wait(3000);

    // ===== Verify Demo Mode is the First UI =====
    console.log('\n📋 Verifying Demo Mode is displayed after fresh install...\n');

    // Check for demo mode welcome message
    const welcomeTexts = [
      'Hey there!',
      'How can I help you today?'
    ];

    let demoModeDetected = false;
    
    for (const text of welcomeTexts) {
      try {
        const element = await page.locator(`text="${text}"`).first();
        const isVisible = await element.isVisible();
        
        if (isVisible) {
          console.log(`✅ Demo mode detected: "${text}" is visible`);
          demoModeDetected = true;
          break;
        }
      } catch (error) {
        console.log(`⚪ Searching for: "${text}"...`);
      }
    }

    // Verify demo mode is shown
    expect(demoModeDetected).toBe(true);
    console.log('\n✅ SUCCESS: Fresh install correctly shows demo mode as first UI');

    // Additional verification: Check for "Get Started" button
    try {
      const getStartedButton = await page.locator('text=/get started/i').first();
      const isVisible = await getStartedButton.isVisible();
      
      if (isVisible) {
        console.log('✅ "Get Started" button found - Demo mode confirmed');
      }
    } catch (error) {
      console.log('⚠️  "Get Started" button not immediately visible');
    }

    // Verify we're NOT on login screen
    try {
      const loginElement = await page.locator('text=/enter.*phone/i').first();
      const loginVisible = await loginElement.isVisible();
      
      if (loginVisible) {
        throw new Error('❌ FAILED: Login screen shown instead of demo mode!');
      }
    } catch (error: any) {
      if (error.message?.includes('FAILED')) {
        throw error;
      }
      // Expected - login screen should not be visible
      console.log('✅ Login screen not shown - Correct behavior');
    }

    console.log('\n🎉 Fresh Install Demo Mode Test PASSED!');
    console.log('   - App freshly installed');
    console.log('   - Demo mode displayed as first UI');
    console.log('   - Ready for subsequent tests\n');
  });
});
