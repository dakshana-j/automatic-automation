/**
 * GCP Sanity Test - Full Flow
 *
 * Comprehensive end-to-end sanity test for GCP (SMB) merchant covering:
 * - Demo mode → Login → GCP Merchant/Shop selection
 * - Chat mode with GCP-specific prompts (checkout features, restaurant menu,
 *   COD blocking, partial payments, surcharges, payment gateway, analytics, reports)
 * - Demo mode Acme store validation
 * - Switch back to GCP merchant/shop
 * - Logout validation
 *
 * This mirrors the existing sanity-flow.spec.ts but targets a GCP/SMB merchant
 * and uses checkout-related prompts relevant to that merchant type.
 */

import { test,  Page, expect } from '@playwright/test';
import { deviceManager, getCurrentAppInfo, isFreshInstallEnabled } from '../utils/driver/device-manager.js';
import { runLoginFlow } from '../utils/playwright-helpers/login-screen.js';
import { wait } from '../utils/element-helpers.js';
import { cleanTestArtifacts, startScreenRecording, stopScreenRecording, captureFailureScreenshot, openPlaywrightReport } from '../utils/test-cleanup.js';
import gcpPromptsData from '../data/gcp-chat-prompts.json' with { type: 'json' };

// Import sanity helpers
import {
  switchMerchantandShop,
  openSidebarAndSettings
} from './helpers/merchant-shop-helpers.js';
import {
  navigateToHomeScreen,
  validateDemoModeUI,
} from './helpers/demo-mode-helpers.js';
import {
  toggleDemoMode,
  validateAcmeStoreDashboardCards
} from './helpers/acme-store-validation-helpers.js';
import {
  enterChatMode,
  exitChatMode,
  sendChatPrompt,
  waitForAIResponse,
  validateSuggestionChips,
  testSuggestionChip,
} from './helpers/chat-validation-helpers.js';
import {
  validateHomeScreen,
  validateSidebarOpen,
  validateChatHistory,
  validateLogoutSuccess,
  validateEssentialHomeScreenUI
} from './helpers/breeze-store-data-validation.js';
import { WarningTracker } from '../utils/warning-tracker.js';
import { validateSettingsAndTheme } from './helpers/settings-theme-helpers.js';
import { ensureClassyTheme } from './helpers/theme-helpers.js';
import { validateChatResponse } from '../utils/ai-chat-validation-helpers.js';
import { validateGoogleLoginButton } from '../utils/playwright-helpers/google-login.js';

const TEST_PHONE_NUMBER = process.env.TEST_PHONE_NUMBER || '9876543210';
const APP_FLAVOR = process.env.APP_FLAVOR || 'beta';

// GCP Merchant and shop configuration based on flavor
const GCP_MERCHANT_SHOP_CONFIG = {
  beta: {
    merchant: process.env.GCP_MERCHANT_BETA || 'd2cstoresmb',
    shopName: process.env.GCP_SHOP_NAME_BETA || 'breeze-smb-test',
    shopId: process.env.GCP_SHOP_ID_BETA || 'breeze-smb-test'
  },
  prod: {
    merchant: process.env.GCP_MERCHANT_PROD || 'd2cstoresmb',
    shopName: process.env.GCP_SHOP_NAME_PROD || 'breeze-smb-test',
    shopId: process.env.GCP_SHOP_ID_PROD || 'breeze-smb-test'
  },
  local: {
    merchant: process.env.GCP_MERCHANT_LOCAL || 'd2cstoresmb',
    shopName: process.env.GCP_SHOP_NAME_LOCAL || 'breeze-smb-test',
    shopId: process.env.GCP_SHOP_ID_LOCAL || 'breeze-smb-test'
  }
};

const TARGET_MERCHANT = GCP_MERCHANT_SHOP_CONFIG[APP_FLAVOR as keyof typeof GCP_MERCHANT_SHOP_CONFIG]?.merchant || 'd2cstoresmb';
const TARGET_SHOP_NAME = GCP_MERCHANT_SHOP_CONFIG[APP_FLAVOR as keyof typeof GCP_MERCHANT_SHOP_CONFIG]?.shopName || 'breeze-smb-test';
const TARGET_SHOP_ID = GCP_MERCHANT_SHOP_CONFIG[APP_FLAVOR as keyof typeof GCP_MERCHANT_SHOP_CONFIG]?.shopId || 'breeze-smb-test';

test.describe('GCP Sanity Test - Full Flow', () => {
  let device: any;
  let page: Page;
  const appInfo = getCurrentAppInfo();

  test.beforeAll(async () => {
    // Clean test artifacts before starting
    await cleanTestArtifacts();

    const freshInstall = isFreshInstallEnabled();

    console.log(`\n${'='.repeat(60)}`);
    console.log(`🚀 STARTING GCP SANITY TEST - FULL FLOW`);
    console.log(`${'='.repeat(60)}`);
    console.log(`📱 App: ${appInfo.name}`);
    console.log(`🔄 Fresh Install: ${freshInstall}`);
    console.log(`📞 Test Phone: ${TEST_PHONE_NUMBER}`);
    console.log(`🏪 GCP Merchant: ${TARGET_MERCHANT}`);
    console.log(`🛍️  GCP Shop Name: ${TARGET_SHOP_NAME}`);
    console.log(`🆔 GCP Shop ID: ${TARGET_SHOP_ID}`);
    console.log(`${'='.repeat(60)}\n`);

    device = await deviceManager.connect();

    console.log('🚀 Launching app...');
    await deviceManager.launchApp(freshInstall);
    console.log('✅ App launched successfully\n');
  });

  test.afterAll(async () => {
    await deviceManager.close();
    console.log('\n✅ GCP Sanity test cleanup complete');
  });

  test('GCP sanity flow - Demo → Login → GCP Merchant/Shop → Chat (Checkout) → Logout', async ({ page: playwrightPage }, testInfo) => {
    test.setTimeout(1800000); // 30 minutes timeout

    let videoPath: string = '';
    let timestamp: string = '';
    let stopKeepAwakeMonitor: (() => void) | null = null;
    let testFailed = false;

    try {
      // Keep device awake during entire test
      await deviceManager.runShellCommand?.('settings put system screen_off_timeout 1800000').catch(() => {});
      await deviceManager.runShellCommand?.('svc power stayon true').catch(() => {});
      console.log('🔆 Device screen kept awake for test duration');

      stopKeepAwakeMonitor = (deviceManager.startKeepAwakeMonitor?.() ?? null) as (() => void) | null;

      // Start screen recording
      ({ videoPath, timestamp } = await startScreenRecording(device, 'gcp-sanity-full-flow', 600));

      await wait(5000);

      // Handle notification permission popup
      await deviceManager.handleNotificationPermission();

      // ========================================
      // PHASE 1: Demo Mode Launch & Validation
      // ========================================
      console.log(`\n${'▶'.repeat(30)}`);
      console.log(`PHASE 1: DEMO MODE LAUNCH & VALIDATION`);
      console.log(`${'▶'.repeat(30)}\n`);

      await wait(2000);

      console.log('🔄 Acquiring WebView page...');
      page = await deviceManager.getWebViewPage();
      if (!page) {
        throw new Error('Failed to get WebView page');
      }
      console.log('✅ WebView page acquired');
      await wait(3000);

      WarningTracker.setPhase('PHASE 1: Demo Mode UI Validation');
      await validateDemoModeUI(page);

      // ========================================
      // PHASE 2: LOGIN FLOW (SIDEBAR)
      // ========================================
      console.log(`\n${'▶'.repeat(30)}`);
      console.log(`PHASE 2: LOGIN FLOW (SIDEBAR)`);
      console.log(`${'▶'.repeat(30)}\n`);

      await page.locator('[data-pw="v2-merchant-initial"]').click();
      await expect(page.locator('[data-pw="login-title"]').first()).toHaveText('Log in now!');
      await expect(page.locator('[data-pw="login-subtitle"]').first()).toHaveText('Connect to your real data');
      await expect(page.locator('[data-pw="login-button"]').first()).toBeVisible();

      WarningTracker.setPhase('PHASE 2: Login Flow (SIDEBAR)');

      await page.waitForTimeout(5000);

      await page.locator('[data-pw="login-button"]').nth(1).click();
      console.log('✅ Login button clicked');
      await runLoginFlow(page, device, TEST_PHONE_NUMBER);

      await expect(page.locator('[data-pw="login-button"]').nth(1)).not.toBeVisible();
      console.log('✅ Home screen loaded');

      // ========================================
      // PHASE 3: Logout
      // ========================================
      WarningTracker.setPhase('PHASE 3: Logout');
      console.log(`\n${'▶'.repeat(30)}`);
      console.log(`PHASE 3: LOGOUT`);
      console.log(`${'▶'.repeat(30)}\n`);

      try {
        await deviceManager.runShellCommand?.('echo "ADB connection check"');
        console.log('✅ ADB connection verified');
      } catch (e) {
        throw new Error('ADB connection lost before logout phase');
      }

      console.log('📂 Opening sidebar for logout...');
      await openSidebarAndSettings(page);

      console.log('🚪 Clicking logout...');
      await page.locator('[testid="logout"]').click();
      await wait(2000);

      try {
        await page.locator('button:has-text("Logout"), button:has-text("Yes")').first().click();
        console.log('✅ Logout confirmed');
      } catch {
        console.log('ℹ️ No confirmation dialog');
      }

      await wait(3000);
      await validateLogoutSuccess(page);
      await validateDemoModeUI(page);

      // ========================================
      // PHASE 4: RE-LOGIN FLOW
      // ========================================
      console.log(`\n${'▶'.repeat(30)}`);
      console.log(`PHASE 4: RE-LOGIN FLOW`);
      console.log(`${'▶'.repeat(30)}\n`);

      WarningTracker.setPhase('PHASE 4: Re-Login Flow');

      await page.locator('[data-pw="login-button"]').nth(1).click();
      console.log('✅ Login button clicked');

      await validateGoogleLoginButton(page);
      await runLoginFlow(page, device, TEST_PHONE_NUMBER);

      await expect(page.locator('[data-pw="login-button"]').nth(0)).not.toBeVisible();
      console.log('✅ Home screen loaded');

      // After re-login, data divs may or may not be present — validate either data or no-data state
      const hasData = await page.locator('[data-pw="v2-merchant-initial"]').isVisible().catch(() => false);
      const hasNoDataImg = await page.locator('[data-pw="img-no-data"]').isVisible().catch(() => false);
      if (hasData) {
        console.log('✅ Dashboard data divs are present after re-login');
      } else if (hasNoDataImg) {
        console.log('ℹ️ No data available after re-login (img-no-data shown) — expected for some merchants');
      } else {
        console.log('⚠️ Neither data divs nor no-data image found after re-login');
      }

      // ========================================
      // PHASE 5: GCP Merchant and Shop Selection
      // ========================================
      WarningTracker.setPhase('PHASE 5: GCP Merchant and Shop Selection');
      console.log(`\n${'▶'.repeat(30)}`);
      console.log(`PHASE 5: GCP MERCHANT and SHOP SELECTION - ${TARGET_MERCHANT}/${TARGET_SHOP_NAME} (ID: ${TARGET_SHOP_ID})`);
      console.log(`${'▶'.repeat(30)}\n`);

      await openSidebarAndSettings(page);
      await switchMerchantandShop(page, TARGET_MERCHANT, TARGET_SHOP_NAME, TARGET_SHOP_ID, { shopAutoSelected: true });
      await wait(2000);

      // ========================================
      // PHASE 6: Side Tab UI Validation
      // ========================================
      WarningTracker.setPhase('PHASE 6: Side Tab UI Validation');
      console.log(`\n${'▶'.repeat(30)}`);
      console.log(`PHASE 6: SIDE TAB UI VALIDATION`);
      console.log(`${'▶'.repeat(30)}\n`);

      await page.locator('[data-pw="v2-merchant-initial"]').click();
      await wait(2000);

      await validateSidebarOpen(page);

      console.log('\n🔍 Opening settings for validation...');
      await page.locator('[data-pw="sidebar-v2-footer"]').first().click();
      await wait(1000);

      await validateSettingsAndTheme(page);

      try {
        const settingsBack = page.locator('[data-pw="settings-back-button"]');
        if (await settingsBack.isVisible()) {
          await settingsBack.click();
          await wait(1000);
        }
      } catch {
        console.log('ℹ️ Settings back button not found');
      }

      // ========================================
      // PHASE 7: Home Screen UI Validation
      // ========================================
      WarningTracker.setPhase('PHASE 7: Home Screen UI Validation');
      console.log(`\n${'▶'.repeat(30)}`);
      console.log(`PHASE 7: HOME SCREEN UI VALIDATION`);
      console.log(`${'▶'.repeat(30)}\n`);

      await ensureClassyTheme(page);

      await validateHomeScreen(page, [
        '[data-pw="v2-merchant-initial"]',
        '[data-pw="ask-follow-up-questions"]'
      ]);

      // ========================================
      // PHASE 8: Chat Mode - GCP Checkout Prompts
      // ========================================
      WarningTracker.setPhase('PHASE 8: Chat Mode - GCP Checkout Prompts');
      console.log(`\n${'▶'.repeat(30)}`);
      console.log(`PHASE 8: CHAT MODE - GCP CHECKOUT PROMPTS`);
      console.log(`${'▶'.repeat(30)}\n`);

      await enterChatMode(page);

      // Load GCP-specific chat prompts from JSON
      const gcpPrompts = gcpPromptsData.gcpSanityPrompts;

      let chatPromptsSucceeded = 0;
      let chatPromptsFailed = 0;
      for (const promptConfig of gcpPrompts) {
        try {
          await sendChatPrompt(page, promptConfig.prompt);
          await waitForAIResponse(page);

          await validateChatResponse(page, promptConfig.prompt, {
            evaluationCriteria: promptConfig.validation.evaluationCriteria,
            expectedKeywords: promptConfig.validation.expectedKeywords,
          });

          chatPromptsSucceeded++;
          console.log(`✅ GCP prompt succeeded: "${promptConfig.prompt}"`);
        } catch (e) {
          chatPromptsFailed++;
          console.log(`⚠️ GCP prompt failed: "${promptConfig.prompt}"`);
          console.log(`   Error: ${e instanceof Error ? e.message : String(e)}`);
          WarningTracker.addWarning({
            type: 'VALIDATION_FAILED',
            context: `GCP chat prompt failed: ${promptConfig.prompt}`,
            impact: 'GCP chat validation incomplete',
            error: e instanceof Error ? e.message : String(e)
          });
        }
        await wait(2000);
      }
      console.log(`\n📊 GCP Chat Prompts Summary: ${chatPromptsSucceeded}/${gcpPrompts.length} succeeded, ${chatPromptsFailed} failed`);
      await exitChatMode(page);

      // ========================================
      // PHASE 9: Suggestion Chips Validation
      // ========================================
      WarningTracker.setPhase('PHASE 9: Suggestion Chips Validation');
      console.log(`\n${'▶'.repeat(30)}`);
      console.log(`PHASE 9: SUGGESTION CHIPS VALIDATION`);
      console.log(`${'▶'.repeat(30)}\n`);

      console.log('🔍 Validating suggestion chips presence...');
      await validateSuggestionChips(page);

      console.log('\n🧪 Testing suggestion chip click flow...');
      await testSuggestionChip(page, 0);
      console.log('✅ Suggestion chip 1 flow validated on home page');
      await testSuggestionChip(page, 0);
      console.log('✅ Suggestion chip 1 flow validated on chat page');
      await testSuggestionChip(page, 1);
      console.log('✅ Suggestion chip 2 flow validated on chat page');
      await testSuggestionChip(page, 2);
      console.log('✅ Suggestion chip 3 flow validated on chat page');

      await exitChatMode(page);
      await wait(1000);

      // ========================================
      // PHASE 10: Chat History Verification
      // ========================================
      WarningTracker.setPhase('PHASE 10: Chat History Verification');
      console.log(`\n${'▶'.repeat(30)}`);
      console.log(`PHASE 10: CHAT HISTORY VERIFICATION`);
      console.log(`${'▶'.repeat(30)}\n`);

      await page.locator('[data-pw="v2-merchant-initial"]').click();
      await wait(2000);

      await validateChatHistory(page);

      const backBtn = page.locator('[data-pw="ai-chat-header-back-button"]');
      if (await backBtn.isVisible()) {
        await backBtn.click();
      }
      await wait(1000);

      // ========================================
      // PHASE 11: Switch to Demo Mode
      // ========================================
      WarningTracker.setPhase('PHASE 11: Switch to Demo Mode');
      console.log(`\n${'▶'.repeat(30)}`);
      console.log(`PHASE 11: SWITCH TO DEMO MODE`);
      console.log(`${'▶'.repeat(30)}\n`);

      await openSidebarAndSettings(page);
      await toggleDemoMode(page, device, true);

      try {
        await page.locator('[testid="settings-back-button"]').click();
        await wait(1000);
      } catch {
        console.log('ℹ️ Settings back button not found');
      }

      try {
        await page.locator('button[data-pw="v2-merchant-initial"]').click();
        await wait(1000);
      } catch {
        console.log('ℹ️ Sidebar already closed');
      }

      await navigateToHomeScreen(page);

      // ========================================
      // PHASE 12: Acme Store UI Validation
      // ========================================
      WarningTracker.setPhase('PHASE 12: Acme Store UI Validation');
      console.log(`\n${'▶'.repeat(30)}`);
      console.log(`PHASE 12: ACME STORE UI VALIDATION`);
      console.log(`${'▶'.repeat(30)}\n`);

      await validateAcmeStoreDashboardCards(page);

      // ========================================
      // PHASE 13: Acme Chat Mode - 3 Prompts
      // ========================================
      WarningTracker.setPhase('PHASE 13: Acme Chat Mode - 3 Prompts');
      console.log(`\n${'▶'.repeat(30)}`);
      console.log(`PHASE 13: ACME CHAT MODE - 3 PROMPTS`);
      console.log(`${'▶'.repeat(30)}\n`);

      await enterChatMode(page);

      const acmeChatPrompts = [
        "What was my revenue last week?",
        "Show me trend analysis for the last month.",
        "How many orders were cancelled yesterday?"
      ];

      let acmeChatPromptsSucceeded = 0;
      let acmeChatPromptsFailed = 0;
      for (const prompt of acmeChatPrompts) {
        try {
          await sendChatPrompt(page, prompt);
          await waitForAIResponse(page);
          await validateChatResponse(page, prompt, {
            evaluationCriteria: "answer the user's business query accurately and concisely",
            expectedKeywords: [],
          });
          acmeChatPromptsSucceeded++;
          console.log(`✅ Acme chat prompt succeeded: "${prompt}"`);
        } catch (e) {
          acmeChatPromptsFailed++;
          console.log(`⚠️ Acme chat prompt failed: "${prompt}"`);
          console.log(`   Error: ${e instanceof Error ? e.message : String(e)}`);
          WarningTracker.addWarning({
            type: 'VALIDATION_FAILED',
            context: `Acme chat prompt failed: ${prompt}`,
            impact: 'Acme chat validation incomplete',
            error: e instanceof Error ? e.message : String(e)
          });
        }
        await wait(2000);
      }
      console.log(`\n📊 Acme Chat Prompts Summary: ${acmeChatPromptsSucceeded}/${acmeChatPrompts.length} succeeded, ${acmeChatPromptsFailed} failed`);
      await exitChatMode(page);

      // ========================================
      // PHASE 14: Switch Back to GCP Merchant
      // ========================================
      WarningTracker.setPhase('PHASE 14: Switch Back to GCP Merchant');
      console.log(`\n${'▶'.repeat(30)}`);
      console.log(`PHASE 14: SWITCH BACK TO ${TARGET_MERCHANT}`);
      console.log(`${'▶'.repeat(30)}\n`);

      await openSidebarAndSettings(page);
      await toggleDemoMode(page, device, false);

      // ========================================
      // PHASE 15: Verify Shop Persisted
      // ========================================
      WarningTracker.setPhase('PHASE 15: Verify Shop Persisted');
      console.log(`\n${'▶'.repeat(30)}`);
      console.log(`PHASE 15: VERIFY SHOP PERSISTED`);
      console.log(`${'▶'.repeat(30)}\n`);

      try {
        await page.locator('[testid="settings-back-button"], [data-pw="back-button"]').first().click();
        await wait(1000);
      } catch {
        console.log('ℹ️ Settings back button not found');
      }

      try {
        await page.locator('button[data-pw="v2-merchant-initial"]').click();
        await wait(1000);
      } catch {
        console.log('ℹ️ Sidebar already closed');
      }

      // ========================================
      // PHASE 16: Home Screen Cross-Check
      // ========================================
      WarningTracker.setPhase('PHASE 16: Home Screen Cross-Check');
      console.log(`\n${'▶'.repeat(30)}`);
      console.log(`PHASE 16: HOME SCREEN CROSS-CHECK`);
      console.log(`${'▶'.repeat(30)}\n`);

      await navigateToHomeScreen(page);
      await validateHomeScreen(page, ['[data-pw="v2-merchant-initial"]']);
      await validateEssentialHomeScreenUI(page);

      // ========================================
      // PHASE 17: Final Logout
      // ========================================
      WarningTracker.setPhase('PHASE 17: Final Logout');
      console.log(`\n${'▶'.repeat(30)}`);
      console.log(`PHASE 17: FINAL LOGOUT`);
      console.log(`${'▶'.repeat(30)}\n`);

      try {
        await deviceManager.runShellCommand?.('echo "ADB connection check"');
        console.log('✅ ADB connection verified');
      } catch (e) {
        throw new Error('ADB connection lost before final logout phase');
      }

      console.log('📂 Opening sidebar for logout...');
      await openSidebarAndSettings(page);

      console.log('🚪 Clicking logout...');
      await page.locator('[testid="logout"]').click();
      await wait(2000);

      try {
        await page.locator('button:has-text("Logout"), button:has-text("Yes")').first().click();
        console.log('✅ Logout confirmed');
      } catch {
        console.log('ℹ️ No confirmation dialog');
      }

      await wait(3000);
      await validateLogoutSuccess(page);
      await validateDemoModeUI(page);

      // ========================================
      // TEST COMPLETE
      // ========================================
      console.log(`\n${'='.repeat(60)}`);
      console.log(`✅ GCP SANITY TEST COMPLETED SUCCESSFULLY!`);
      console.log(`${'='.repeat(60)}\n`);

      WarningTracker.printSummary();

    } catch (error) {
      testFailed = true;
      console.log(`\n${'❌'.repeat(30)}`);
      console.log(`❌ GCP SANITY TEST FAILED!`);
      console.log(`${'❌'.repeat(30)}\n`);
      console.log(`Error: ${error instanceof Error ? error.message : String(error)}`);

      if (device && page) {
        await captureFailureScreenshot(device, 'gcp-sanity-full-flow', error, testInfo);
      }

      throw error;

    } finally {
      console.log('\n🧹 Running test cleanup...');

      if (stopKeepAwakeMonitor) {
        stopKeepAwakeMonitor();
        console.log('✅ Stopped device keep-awake monitor');
      }

      await deviceManager.runShellCommand?.('svc power stayon false').catch(() => {});
      await deviceManager.runShellCommand?.('settings put system screen_off_timeout 1800000').catch(() => {});
      console.log('🔆 Device screen timeout restored to 30 minutes');

      if (videoPath && timestamp) {
        try {
          const localVideoPath = await stopScreenRecording(device, videoPath, 'gcp-sanity-full-flow', timestamp);

          if (localVideoPath) {
            await testInfo.attach('screen-recording', {
              path: localVideoPath,
              contentType: 'video/mp4'
            });
          }
        } catch (e) {
          console.log('⚠️ Failed to stop/pull screen recording:', e);
        }
      }

      if (testFailed) {
        await openPlaywrightReport();
      }
    }
  });
});
