/**
 * Focused test: Suggestion Chips + Data Sources
 *
 * Ported from lighthouse-ios. Runs only 5 phases; assumes the app is already
 * installed on the device (FRESH_INSTALL_APP is NOT required for this spec).
 *
 * Uses the unified IDeviceManager / Page abstraction so it runs on both
 * Android (Playwright) and iOS (Appium/WebdriverIO via Page proxy).
 *
 * Phases:
 *   0. Connect & Login
 *   1. Suggestion Chips Validation   (chips visible + click → AI response)
 *   2. Data Source - Shopify          (ensure connected + 3 prompts)
 *   3. Data Source - Google           (ensure connected + 3 prompts)
 *   4. Data Source - Meta             (ensure connected + 3 prompts)
 *
 * Run:
 *   pnpm test:sanity:chips:android
 *   pnpm test:sanity:chips:ios
 */

import { test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { deviceManager } from '../utils/driver/device-manager.js';
import { PLATFORM, isIOS } from '../config/platform.config.js';
import { getMerchantShopConfig, APP_FLAVOR, isFreshInstallEnabled } from '../config/app.config.js';
import { runLoginFlow } from '../utils/login/login-flow.js';
import { wait, logStep, isVisible, clickElement } from '../utils/element-helpers.js';
import { AppLocators } from '../locators/app.locators.js';
import { WarningTracker } from '../utils/warning-tracker.js';
import { navigateToHomeScreen } from './helpers/demo-mode-helpers.js';
import { openSidebarAndSettings, openDataSourcesFromSettings } from './helpers/merchant-shop-helpers.js';
import {
  exitChatMode,
  validateSuggestionChips,
  testSuggestionChip,
  sendChatPrompt,
  waitForAIResponse,
  validateNewChatButton,
} from './helpers/chat-validation-helpers.js';
import { DATA_SOURCE_SANITY_PROMPTS, runDataSourcePrompts } from './helpers/data-source-sanity.js';
import { deleteSources, ensureShopifyConnected, ensureGoogleConnected, ensureMetaConnected } from '../utils/playwright-helpers/data-sources.js';
import { captureScreenshot } from '../utils/screenshot-helper.js';
import { startRecording, stopAndSaveRecording } from '../utils/recording-helper.js';

const TEST_PHONE = process.env.TEST_PHONE_NUMBER || '';

// ─── Navigation helpers ──────────────────────────────────────────────────────

async function goToNewChatGreeting(page: Page): Promise<void> {
  await navigateToHomeScreen(page);
  await wait(1000);

  await clickElement(page, AppLocators.home.merchantInitial);

  console.log('   Waiting for new-chat-button to appear in sidebar...');
  try {
    await page.waitForSelector('[data-pw="new-chat-button"]', { timeout: 8000 });
    console.log('   new-chat-button found');
  } catch {
    console.log('   waitForSelector timed out, attempting click anyway...');
    await wait(2000);
  }

  const cleared = await (async () => {
    try {
      await clickElement(page, '[data-pw="new-chat-button"]');
      return true;
    } catch {
      return false;
    }
  })();
  if (!cleared) {
    throw new Error('Could not click New Chat button — is the sidebar open?');
  }
  await validateNewChatButton(page);
}

async function exitDataSourcesToHome(page: Page): Promise<void> {
  const tryBack = async (sel: string) => {
    try {
      const visible = await isVisible(page, sel);
      if (visible) {
        await clickElement(page, sel);
        await wait(1500);
        return true;
      }
    } catch {}
    return false;
  };

  // Dismiss any lingering "Yes, remove" confirmation dialog
  try {
    const removeVisible = await isVisible(page, 'button[data-pw="remove-source"]');
    if (removeVisible) {
      console.log('   Lingering remove-source dialog detected — dismissing before back navigation');
      await clickElement(page, 'button[data-pw="remove-source"]');
      await wait(1000);
    }
  } catch {}

  await tryBack('[data-pw="data-source-back-button"]');
  await tryBack('[data-pw="settings-back-button"]');
  await tryBack('[data-pw="sidebar-v2-toggle"]');
  await wait(2000);

  // Poll for home screen — re-switch WebView context if needed (iOS)
  let homeReady = false;
  for (let attempt = 0; attempt < 4 && !homeReady; attempt++) {
    try {
      await page.waitForSelector('[data-pw="v2-merchant-initial"]', { timeout: 5000 });
      homeReady = true;
    } catch {
      if (attempt < 3) {
        console.log(`   Home not ready yet (attempt ${attempt + 1})${isIOS ? ' — re-switching WebView...' : ''}`);
        if (isIOS) await deviceManager.switchToWebView?.();
        await wait(2000);
      }
    }
  }

  if (!homeReady) {
    console.log('v2-merchant-initial still not visible — falling back to navigateToHomeScreen');
    await navigateToHomeScreen(page);
  }
}

// ─── Spec ────────────────────────────────────────────────────────────────────

test.describe('Chips & Data Sources', () => {
  let page: Page;

  test.beforeAll(async () => {
    console.log('\n' + '═'.repeat(60));
    console.log('🔬 CHIPS & DATA SOURCES FOCUSED TEST');
    console.log(`📱 Platform: ${PLATFORM.toUpperCase()}`);
    console.log(`📦 Flavor:   ${APP_FLAVOR}`);
    console.log('═'.repeat(60) + '\n');

    await deviceManager.connect();

    if (isFreshInstallEnabled()) {
      await deviceManager.launchApp(true);
    }

    page = await deviceManager.getPage();

    if (isIOS) {
      await (deviceManager as any).handleNotificationPermission?.();
    }
  });

  test.afterAll(async () => {
    try {
      await stopAndSaveRecording((deviceManager as any).getDriver?.(), 'chips-and-sources');
    } catch {}
    try {
      await deviceManager.close();
    } catch {}
  });

  // ── Phase 0: Connect & Login ─────────────────────────────────────────────
  test('Phase 0: Connect & Login', async () => {
    logStep('PHASE 0: CONNECT & LOGIN');
    WarningTracker.setPhase('PHASE 0: CONNECT & LOGIN');

    await startRecording((deviceManager as any).getDriver?.(), { timeLimit: 600, videoQuality: 'medium' });
    await wait(3000);

    const currentUrl = await page.url();
    console.log(`   Current URL: ${currentUrl}`);
    const isLoggedOut = currentUrl.includes('demoMode=true') || currentUrl.includes('cookieExpired=1');

    if (isLoggedOut) {
      console.log('🔐 Not logged in — running login flow...');
      await runLoginFlow(page, TEST_PHONE, process.env.TEST_OTP || '', deviceManager.getDriver?.() as any);
      await wait(3000);
      if (isIOS) {
        page = await deviceManager.getPage();
      }
    } else {
      console.log('Already logged in — navigating to home screen');
      await navigateToHomeScreen(page);
    }
  });

  // ── Phase 1: Suggestion Chips Validation ─────────────────────────────────
  test('Phase 1: Suggestion Chips Validation', async () => {
    logStep('PHASE 1: SUGGESTION CHIPS VALIDATION');
    WarningTracker.setPhase('PHASE 1: SUGGESTION CHIPS VALIDATION');

    page = await deviceManager.getPage();
    await goToNewChatGreeting(page);

    console.log('💬 Sending seed prompt to trigger suggestion chips...');
    await sendChatPrompt(page, 'What is my total revenue?');
    await waitForAIResponse(page);
    console.log('AI responded — chips should now be visible');

    await validateSuggestionChips(page);
    console.log('All suggestion chips visible');

    await testSuggestionChip(page, 0);
    console.log('AI responded to suggestion chip');

    await exitChatMode(page);
  });

  // ── Phase 2: Data Source - Shopify ───────────────────────────────────────
  test('Phase 2: Data Source - Shopify', async () => {
    logStep('PHASE 2: DATA SOURCE - SHOPIFY');
    WarningTracker.setPhase('PHASE 2: DATA SOURCE - SHOPIFY');

    page = await deviceManager.getPage();
    const androidDevice = (deviceManager as any).getDevice?.() ?? null;
    await deleteSources(page, androidDevice);
    await ensureShopifyConnected(page, androidDevice);
    await exitDataSourcesToHome(page);
    await runDataSourcePrompts(page, DATA_SOURCE_SANITY_PROMPTS.shopify, 'Shopify');
  });

  // ── Phase 3: Data Source - Google ────────────────────────────────────────
  test('Phase 3: Data Source - Google', async () => {
    logStep('PHASE 3: DATA SOURCE - GOOGLE');
    WarningTracker.setPhase('PHASE 3: DATA SOURCE - GOOGLE');

    page = await deviceManager.getPage();

    // Exit any active chat before opening settings
    try {
      const chatBackVisible = await isVisible(page, '[data-pw="ai-chat-header-back-button"]');
      if (chatBackVisible) {
        await clickElement(page, '[data-pw="ai-chat-header-back-button"]');
        await wait(2000);
        console.log('   Exited chat view before opening settings');
      }
    } catch {}

    await openDataSourcesFromSettings(page);
    await ensureGoogleConnected(page, (deviceManager as any).getDevice?.() ?? null);
    await exitDataSourcesToHome(page);
    await runDataSourcePrompts(page, DATA_SOURCE_SANITY_PROMPTS.google, 'Google');
  });

  // ── Phase 4: Data Source - Meta ──────────────────────────────────────────
  test('Phase 4: Data Source - Meta', async () => {
    logStep('PHASE 4: DATA SOURCE - META');
    WarningTracker.setPhase('PHASE 4: DATA SOURCE - META');

    page = await deviceManager.getPage();

    try {
      const chatBackVisible = await isVisible(page, '[data-pw="ai-chat-header-back-button"]');
      if (chatBackVisible) {
        await clickElement(page, '[data-pw="ai-chat-header-back-button"]');
        await wait(2000);
        console.log('   Exited chat view before opening settings');
      }
    } catch {}

    await openDataSourcesFromSettings(page);
    await ensureMetaConnected(page);
    await exitDataSourcesToHome(page);
    await runDataSourcePrompts(page, DATA_SOURCE_SANITY_PROMPTS.meta, 'Meta');
  });
});
