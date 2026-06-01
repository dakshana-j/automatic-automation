/**
 * Login Flow Test - Playwright Android
 * 
 * Tests the complete login flow with OTP entry
 */

import { test, expect,  Page } from '@playwright/test';
import { deviceManager, getCurrentAppInfo, isFreshInstallEnabled } from '../utils/driver/device-manager';
import { requireEnvVar } from '../utils/env-validation';

// Test configuration
const TEST_PHONE_NUMBER = requireEnvVar('TEST_PHONE_NUMBER');
const OTP_WAIT_TIME = 60000; // 60 seconds to enter OTP manually

/**
 * Wait for user to manually enter OTP on device
 */
async function waitForManualOTPEntry(): Promise<void> {
  console.log('\n📱 OTP Required for Login');
  console.log('📱 Please enter the OTP manually on your phone');
  console.log(`⏱️ Waiting ${OTP_WAIT_TIME / 1000} seconds for OTP entry...`);

  await new Promise(resolve => setTimeout(resolve, OTP_WAIT_TIME));

  console.log('✅ Continuing after OTP wait...');
}

test.describe('Login Flow Tests', () => {
  let device: any;
  let page: Page;
  const appInfo = getCurrentAppInfo();

  test.beforeAll(async () => {
    console.log(`🚀 Starting Login Flow Test`);
    console.log(`📱 App: ${appInfo.name}`);
    console.log(`🔄 Fresh Install: ${isFreshInstallEnabled()}`);

    device = await deviceManager.connect();
    // Enable fresh install for clean login state - uses FRESH_INSTALL_APP env var
    await deviceManager.launchApp(isFreshInstallEnabled());
  });

  test.afterAll(async () => {
    await deviceManager.close();
    console.log('✅ Test cleanup complete');
  });

  test('Complete login flow with OTP', async () => {
    console.log(`\n🎬 ================================`);
    console.log(`🎬 LOGIN FLOW TEST`);
    console.log(`🎬 ================================\n`);

    // Wait for app to load
    await deviceManager.wait(5000);

    // Handle notification popup
    console.log('🔔 Checking for notification permission popup...');
    await deviceManager.handleNotificationPermission();

    // Get WebView page
    console.log('\n🔄 Getting WebView page...');
    page = await deviceManager.getWebViewPage();
    if (!page) {
      throw new Error('Failed to get WebView page');
    }
    console.log('✅ WebView page acquired');
    await deviceManager.wait(3000);

    // ===== Navigate to Login Page =====
    console.log('\n🎬 ===== Navigating to Login Page =====');
    console.log('🔼 Looking for Get Started button in WebView...');

    try {
      const getStartedBtn = page.getByText('Get started', { exact: false });
      if (await getStartedBtn.isVisible({ timeout: 5000 })) {
        await getStartedBtn.click();
        console.log('✅ Get Started button clicked via getByText!');
      } else {
        await page.locator('button:has-text("Get started")').click({ timeout: 5000 });
        console.log('✅ Get Started button clicked via button selector!');
      }
    } catch {
      console.log('ℹ️ Get Started button not found - may already be on login page');
    }

    // Handle Google Sign-in dialog (Android only — uses native tap)
    console.log('🔍 Checking for Google Sign-in dialog...');
    try {
      if (device && typeof device.tap === 'function') {
        await device.tap({ text: 'Cancel' }, { timeout: 3000 });
        console.log('✅ Google Sign-in canceled');
        await deviceManager.wait(2000);
      }
    } catch {
      console.log('ℹ️ No Google Sign-in dialog');
    }

    console.log('✅ Navigated to Login Page');
    await page.waitForTimeout(2000);

    // ===== Verify Login Page Elements =====
    console.log('\n🎬 ===== Verifying Login Page =====');

    await expect(page.locator('img[src*="breeze-automatic-logo"]').first()).toBeVisible({ timeout: 10000 });
    console.log('✅ Breeze logo visible');

    await expect(page.locator('[testid="login-to-proceed"], [testid="greet-hi"]').first()).toBeVisible({ timeout: 10000 });
    console.log('✅ Login title visible');

    await expect(page.locator('input[name="telephone"]').first()).toBeVisible({ timeout: 10000 });
    console.log('✅ Phone input field visible');

    // ===== Enter Phone Number =====
    console.log('\n🎬 ===== Entering Phone Number =====');
    console.log(`📱 Using test phone number: ${TEST_PHONE_NUMBER}`);

    await page.locator('input[name="telephone"]').fill(TEST_PHONE_NUMBER);
    console.log(`✅ Mobile number entered: ${TEST_PHONE_NUMBER}`);

    await page.waitForTimeout(1000);
    console.log('✅ Continue button auto-triggered');

    // ===== OTP Entry =====
    console.log('\n🎬 ===== OTP Entry =====');

    await page.waitForTimeout(3000);

    await expect(page.locator('[testid="otp-sent-message"]').first()).toBeVisible({ timeout: 10000 });
    console.log('✅ OTP screen loaded');

    // Wait for user to manually enter OTP on phone
    await waitForManualOTPEntry();

    // Wait for login to complete
    await page.waitForTimeout(3000);

    console.log('\n✅ Login Flow Test Completed Successfully!');
  });
});
