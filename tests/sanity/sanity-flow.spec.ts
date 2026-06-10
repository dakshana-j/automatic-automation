/**
 * Sanity Test - Unified Full Flow (27 phases)
 *
 * Works on both Android (PLATFORM=android) and iOS (PLATFORM=ios).
 *
 * Android-only phases: background/foreground, keep-awake monitor, screen recording
 * iOS-only phases: bridge functionality (base64 download + clipboard)
 *
 * Run:
 *   PLATFORM=android pnpm test:sanity
 *   PLATFORM=ios     pnpm test:sanity:ios
 */

import { test, Page, expect } from '@playwright/test';
import { deviceManager } from '../utils/driver/device-manager.js';
import { PLATFORM, isAndroid, isIOS } from '../config/platform.config.js';
import { ANDROID_APP_CONFIG, getCurrentAppInfo, isFreshInstallEnabled, getMerchantShopConfig, APP_FLAVOR } from '../config/app.config.js';
import { runLoginFlow } from '../utils/login/login-flow.js';
import { wait } from '../utils/element-helpers.js';
import {
  cleanTestArtifacts,
  startScreenRecording,
  stopScreenRecording,
  captureFailureScreenshot,
  openPlaywrightReport,
} from '../utils/test-cleanup.js';
import sanityPromptsData from '../data/chat-prompts.json' with { type: 'json' };
import { WarningTracker } from '../utils/warning-tracker.js';
// import { visualCheckpoint } from '../utils/visual-checkpoint.js';

// Sanity helpers
import { switchMerchantandShop, openSidebarAndSettings as openSidebarAndSettingsLegacy } from './helpers/merchant-shop-helpers.js';
import { performLogout, openSidebarAndSettings } from './helpers/ios-click-helpers.js';
import { navigateToHomeScreen, validateDemoModeUI } from './helpers/demo-mode-helpers.js';
import { toggleDemoMode, validateAcmeStoreDashboardCards } from './helpers/acme-store-validation-helpers.js';
import {
  enterChatMode,
  exitChatMode,
  sendChatPrompt,
  waitForAIResponse,
  validateSuggestionChips,
  testSuggestionChip,
  validateChartComponent,
  validateMultimodalityModal,
  validateNewChatButton,
} from './helpers/chat-validation-helpers.js';
import {
  validateHomeScreen,
  validateSidebarOpen,
  validateChatHistory,
  validateLogoutSuccess,
  validateBreezeDashboardCards,
  validateEssentialHomeScreenUI,
} from './helpers/breeze-store-data-validation.js';
import { validateSettingsAndTheme } from './helpers/settings-theme-helpers.js';
import { ensureClassyTheme } from './helpers/theme-helpers.js';
import { validateChatResponse } from '../utils/ai-chat-validation-helpers.js';
import { DATA_SOURCE_SANITY_PROMPTS, runDataSourcePrompts } from './helpers/data-source-sanity.js';
import { deleteSources, validateUIAfterDisconnection } from '../utils/playwright-helpers/data-sources.js';
import { ensureGoogleConnected } from './helpers/google-connection.js';
import { ensureMetaConnected } from './helpers/meta-connection.js';
import { ensureShopifyConnected } from './helpers/shopify-connection.js';
import { testChatHitlPrompts } from '../hitl/chatHitlPrompts.js';
import { validateGoogleLoginButton } from '../utils/playwright-helpers/google-login.js';
import {
  validateSidebarFooterImage,
  validateHardwareBackButton,
} from './helpers/sidebar-settings-validation.js';
import {
  DEMO_MODE_PROMPTS,
  executeAllDemoPrompts,
  printDemoTestSummary
} from '../utils/playwright-helpers/demo-mode-chat';

// ── Config ────────────────────────────────────────────────────────────────

const TEST_PHONE_NUMBER = process.env.TEST_PHONE_NUMBER || '9876543210';
const merchantShopConfig = getMerchantShopConfig();
const TARGET_MERCHANT = merchantShopConfig.merchant;
const TARGET_SHOP_NAME = merchantShopConfig.shop;
const TARGET_SHOP_ID = merchantShopConfig.shopId;

// ── Test suite ────────────────────────────────────────────────────────────

test.describe('Sanity Test - Full Flow', () => {
  let page: Page;
  const appInfo = getCurrentAppInfo();

  test.beforeAll(async () => {
    await cleanTestArtifacts();

    const freshInstall = isFreshInstallEnabled();

    console.log(`\n${'='.repeat(60)}`);
    console.log(`🚀 STARTING SANITY TEST - FULL FLOW [${PLATFORM.toUpperCase()}]`);
    console.log(`${'='.repeat(60)}`);
    console.log(`📱 App: ${appInfo.name}`);
    console.log(`🔄 Fresh Install: ${freshInstall}`);
    console.log(`📞 Test Phone: ${TEST_PHONE_NUMBER}`);
    console.log(`🏪 Target Merchant: ${TARGET_MERCHANT}`);
    console.log(`🛍️  Target Shop: ${TARGET_SHOP_NAME} (ID: ${TARGET_SHOP_ID})`);
    console.log(`${'='.repeat(60)}\n`);

    await deviceManager.connect();

    console.log('🚀 Launching app...');
    await deviceManager.launchApp(freshInstall);
    console.log('✅ App launched successfully\n');
  });

  test.afterAll(async () => {
    await deviceManager.close();
    console.log('\n✅ Sanity test cleanup complete');
  });

  test(
    'Complete sanity flow - Demo → Login → Merchant/Shop → Chat/Voice → Logout',
    async ({ page: playwrightPage }, testInfo) => {
      test.setTimeout(2400000); // 40 minutes

      let videoPath = '';
      let timestamp = '';
      let stopKeepAwakeMonitor: (() => void) | null = null;
      let testFailed = false;

      // Android-specific: get AndroidDevice reference for keep-awake/recording
      const androidDevice = isAndroid
        ? (deviceManager as any).getDevice?.()
        : null;

      try {
        // ── Android-only: keep device awake ─────────────────────────────
        if (isAndroid && androidDevice) {
          await androidDevice.shell('settings put system screen_off_timeout 1800000').catch(() => {});
          await androidDevice.shell('svc power stayon true').catch(() => {});
          // Keep USB connection alive — prevents ADB ETIMEDOUT on long runs
          await androidDevice.shell('settings put global stay_on_while_plugged_in 3').catch(() => {});
          console.log('🔆 Device screen kept awake for test duration');
          stopKeepAwakeMonitor = (deviceManager as any).startKeepAwakeMonitor?.() || null;
          ({ videoPath, timestamp } = await startScreenRecording(androidDevice, 'sanity-full-flow', 600));
        }

        await wait(5000);

        // Handle notification permission popup
        await deviceManager.handleNotificationPermission();

      //  // ── PHASE 1: Demo Mode Launch & Validation ───────────────────────
        console.log(`\n${'▶'.repeat(30)}`);
        console.log(`PHASE 1: DEMO MODE LAUNCH & VALIDATION`);
        console.log(`${'▶'.repeat(30)}\n`);
        WarningTracker.setPhase('PHASE 1: Demo Mode UI Validation');

        console.log('🔄 Acquiring WebView page...');
        page = await deviceManager.getPage();
        if (!page) throw new Error('Failed to get WebView page');
        console.log('✅ WebView page acquired');
        await wait(3000);
        // Extra settle time: demo-mode metric cards animate their numbers on
        // first render — wait for counters to finish before visual snapshot.
        await page.waitForTimeout(4000);

        //await visualCheckpoint(page, 'demo-mode-landing', testInfo);

      //  //── PHASE 2: Login Flow ──────────────────────────────────────────
        // console.log(`\n${'▶'.repeat(30)}`);
        // console.log(`PHASE 2: LOGIN FLOW (SIDEBAR)`);
        // console.log(`${'▶'.repeat(30)}\n`);
        // WarningTracker.setPhase('PHASE 2: Login Flow');

        // // ── Platform-safe assertion helpers ─────────────────────────────
        // // Playwright expect() matchers don't work with the WebdriverIO Page
        // // proxy on iOS — use innerText()/isVisible() from the proxy instead.
        // const assertText = async (selector: string, expected: string, nth = 0, timeout = 15000) => {
        //   if (isIOS) {
        //     // Use JS evaluate to read innerText directly from the WebView DOM —
        //     // WebdriverIO getText() returns "" for off-screen / animating elements.
        //     const deadline = Date.now() + timeout;
        //     let text = '';
        //     while (Date.now() < deadline) {
        //       try {
        //         const result = await (page as any).evaluate(
        //           ({ sel, n }: { sel: string; n: number }) => {
        //             const els = document.querySelectorAll(sel);
        //             const el = els[n];
        //             return el ? (el as HTMLElement).innerText || el.textContent || '' : '__NOT_FOUND__';
        //           },
        //           { sel: selector, n: nth },
        //         );
        //         text = result ?? '';
        //         if (text === '__NOT_FOUND__') {
        //           // element not in DOM yet — keep waiting
        //         } else if (text.includes(expected)) {
        //           return;
        //         }
        //       } catch { /* retry */ }
        //       await new Promise(r => setTimeout(r, 500));
        //     }
        //     throw new Error(`Expected "${expected}" in "${text}" for ${selector}[${nth}] (timeout ${timeout}ms)`);
        //   } else {
        //     const loc = (page as any).locator(selector);
        //     await expect(nth === 0 ? loc.first() : loc.nth(nth)).toHaveText(expected);
        //   }
        // };
        // const assertNotVisible = async (selector: string, nth = 0, timeout = 15000) => {
        //   if (isIOS) {
        //     // Use JS evaluate to check visibility — proxy isVisible() may be unreliable.
        //     const deadline = Date.now() + timeout;
        //     while (Date.now() < deadline) {
        //       try {
        //         const hidden = await (page as any).evaluate(
        //           ({ sel, n }: { sel: string; n: number }) => {
        //             const els = document.querySelectorAll(sel);
        //             const el = els[n] as HTMLElement | undefined;
        //             if (!el) return true; // not in DOM = not visible
        //             const style = window.getComputedStyle(el);
        //             return style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0' || el.offsetParent === null;
        //           },
        //           { sel: selector, n: nth },
        //         );
        //         if (hidden) return;
        //       } catch { return; }
        //       await new Promise(r => setTimeout(r, 500));
        //     }
        //     throw new Error(`Expected ${selector}[${nth}] to be hidden but it is still visible after ${timeout}ms`);
        //   } else {
        //     const loc = (page as any).locator(selector);
        //     await expect(nth === 0 ? loc.first() : loc.nth(nth)).not.toBeVisible();
        //   }
        // };
        // await page.locator('[data-pw="v2-merchant-initial"]').click();
        // await assertText('[data-pw="login-title"]', 'Log in now!');
        // await assertText('[data-pw="login-subtitle"]', 'Connect to your real data');

        // await page.waitForTimeout(5000);
        // await page.locator('[data-pw="login-button"]').nth(1).click();
        // console.log('✅ Login button clicked');
        // await page.waitForTimeout(5000);
        // // await visualCheckpoint(page, 'login-screen', testInfo);
        // await runLoginFlow(page, TEST_PHONE_NUMBER, undefined, androidDevice);

        // await assertNotVisible('[data-pw="login-button"]', 1);
        // console.log('✅ Home screen loaded');

        // ── PHASE 3: Logout ──────────────────────────────────────────────
        // WarningTracker.setPhase('PHASE 3: Logout');
        // console.log(`\n${'▶'.repeat(30)}`);
        // console.log(`PHASE 3: LOGOUT`);
        // console.log(`${'▶'.repeat(30)}\n`);

        // if (isAndroid && androidDevice) {
        //   await androidDevice.shell('echo "ADB connection check"');
        //   console.log('✅ ADB connection verified');
        // }

        // // performLogout: opens sidebar → clicks logout → confirms dialog →
        // // re-acquires WebView context on iOS
        // page = await performLogout(page, isIOS ? deviceManager : undefined);
        // await validateLogoutSuccess(page);

        // // Close sidebar after logout — home screen is behind it.
        // // Guard against the element detaching mid-click (DOM flushes on navigation).
        // const sidebarClose = page.locator('[data-pw="settings-back-button"]');
        // if (await sidebarClose.isVisible()) {
        //   try {
        //     await sidebarClose.click({ timeout: 5000 });
        //     console.log('✅ Sidebar closed after logout');
        //     await wait(1000);
        //   } catch {
        //     console.log('ℹ️  Sidebar back-button detached before click — already navigated away');
        //   }
        // }

        //  await validateDemoModeUI(page);

        // // // // ── PHASE 4: Re-Login ────────────────────────────────────────────
        // console.log(`\n${'▶'.repeat(30)}`);
        // console.log(`PHASE 4: RE-LOGIN FLOW`);
        // console.log(`${'▶'.repeat(30)}\n`);
        // WarningTracker.setPhase('PHASE 4: Re-Login Flow');

        // await page.locator('[data-pw="login-button"]').nth(1).click();
        // await validateGoogleLoginButton(page);
        // await runLoginFlow(page, TEST_PHONE_NUMBER, undefined, androidDevice);
        // await assertNotVisible('[data-pw="login-button"]', 0);
        // console.log('✅ Home screen loaded');

       // ── PHASE 5: Merchant and Shop Selection ─────────────────────────
        // WarningTracker.setPhase('PHASE 5: Merchant and Shop Selection');
        // console.log(`\n${'▶'.repeat(30)}`);
        // console.log(`PHASE 5: MERCHANT and SHOP SELECTION`);
        // console.log(`${'▶'.repeat(30)}\n`);

        // await openSidebarAndSettings(page);
        // await switchMerchantandShop(page, TARGET_MERCHANT, TARGET_SHOP_NAME, TARGET_SHOP_ID);
        // await wait(2000);
      

        // // // ── PHASE 6: Side Tab UI Validation ─────────────────────────────
        // WarningTracker.setPhase('PHASE 6: Side Tab UI Validation');
        // console.log(`\n${'▶'.repeat(30)}`);
        // console.log(`PHASE 6: SIDE TAB UI VALIDATION`);
        // console.log(`${'▶'.repeat(30)}\n`);

        // await page.locator('[data-pw="v2-merchant-initial"]').click();
        // await wait(2000);
        // await validateSidebarOpen(page);

        // await page.locator('[data-pw="sidebar-v2-footer"]').first().click();
        // await wait(1000);
        // await validateSettingsAndTheme(page);

        // await visualCheckpoint(page, 'settings-screen', testInfo);

      //   try {
      //     if (await page.locator('[data-pw="settings-back-button"]').isVisible()) {
      //       await page.locator('[data-pw="settings-back-button"]').click();
      //       await wait(1000);
      //     }
      //   } catch { console.log('ℹ️ Settings back button not found'); }

      //   // await visualCheckpoint(page, 'sidebar-open', testInfo);

      //   // ── PHASE 7: Home Screen Data Validation ─────────────────────────
      //   WarningTracker.setPhase('PHASE 7: Home Screen Data Validation');
      //   console.log(`\n${'▶'.repeat(30)}`);
      //   console.log(`PHASE 7: HOME SCREEN DATA VALIDATION`);
      //   console.log(`${'▶'.repeat(30)}\n`);

      //   await ensureClassyTheme(page);
      //   await validateHomeScreen(page, [
      //     '[data-pw="v2-merchant-initial"]',
      //     '[data-pw="ask-follow-up-questions"]',
      //   ]);
      //   await validateBreezeDashboardCards(page);
      //   // await visualCheckpoint(page, 'home-screen-data', testInfo);

      //   // ── PHASE 7A: Sidebar Footer Image (Android-only BZ-2079) ────────
      //   WarningTracker.setPhase('PHASE 7A: BZ-2079 Sidebar Footer Image');
      //   if (isAndroid) {
      //     console.log(`\n${'▶'.repeat(30)}`);
      //     console.log(`PHASE 7A: BZ-2079 SIDEBAR FOOTER IMAGE VALIDATION`);
      //     console.log(`${'▶'.repeat(30)}\n`);
      //     try {
      //       await validateSidebarFooterImage(page);
      //       console.log('✅ BZ-2079 sidebar footer image validation passed');
      //     } catch (e) {
      //       WarningTracker.addWarning({
      //         type: 'VALIDATION_FAILED',
      //         context: 'BZ-2079: Sidebar footer Image component validation failed',
      //         impact: 'Image component may crash on AI routes with dark theme',
      //         error: e instanceof Error ? e.message : String(e),
      //       });
      //     }
      //   }

      //   // ── PHASE 7B: Hardware Back Button (Android-only BZ-2079) ────────
      //   WarningTracker.setPhase('PHASE 7B: BZ-2079 Hardware Back Button');
      //   if (isAndroid && androidDevice) {
      //     console.log(`\n${'▶'.repeat(30)}`);
      //     console.log(`PHASE 7B: BZ-2079 HARDWARE BACK BUTTON VALIDATION`);
      //     console.log(`${'▶'.repeat(30)}\n`);
      //     try {
      //       const backResults = await validateHardwareBackButton(page, androidDevice);
      //       if (backResults.failed > 0) {
      //         WarningTracker.addWarning({
      //           type: 'VALIDATION_FAILED',
      //           context: `BZ-2079: Hardware back button - ${backResults.failed} test(s) failed`,
      //           impact: 'Back button may not return to Data Sources from nested modals',
      //           error: `${backResults.passed} passed, ${backResults.failed} failed`,
      //         });
      //       }
      //     } catch (e) {
      //       WarningTracker.addWarning({
      //         type: 'VALIDATION_FAILED',
      //         context: 'BZ-2079: Hardware back button validation failed',
      //         impact: 'Hardware back button modal navigation may be broken',
      //         error: e instanceof Error ? e.message : String(e),
      //       });
      //     }

      //     try {
      //       if (await page.locator('[data-pw="settings-back-button"]').isVisible({ timeout: 3000 }).catch(() => false)) {
      //         await page.locator('[data-pw="settings-back-button"]').click();
      //         await wait(1000);
      //       }
      //     } catch { console.log('ℹ️ Could not click settings back button during cleanup'); }
      //   }

      //   // ── PHASE 8: Chat Mode - Prompts ─────────────────────────────────
      //   WarningTracker.setPhase('PHASE 8: Chat Mode - Prompts');
      //   console.log(`\n${'▶'.repeat(30)}`);
      //   console.log(`PHASE 8: CHAT MODE - PROMPTS`);
      //   console.log(`${'▶'.repeat(30)}\n`);

      //   await enterChatMode(page);

      //   const chatPrompts = sanityPromptsData.sanityPrompts.map((p: any) => p.prompt);
      //   let chatPromptsSucceeded = 0;
      //   let chatPromptsFailed = 0;
      //   let chatVisualCheckpointDone = false;

      //   for (const prompt of chatPrompts) {
      //     try {
      //       const responseIndex = await sendChatPrompt(page, prompt);
      //       await waitForAIResponse(page, 60000, responseIndex);
      //       await validateChatResponse(page, prompt, {
      //         evaluationCriteria: "answer the user's business query accurately and concisely",
      //         expectedKeywords: [],
      //         responseIndex,
      //       });
      //       const chartValidated = await validateChartComponent(page, prompt, responseIndex);
      //       if (!chartValidated) throw new Error(`Chart validation failed for: "${prompt}"`);

      //       if (!chatVisualCheckpointDone) {
      //         // await visualCheckpoint(page, 'chat-mode-active', testInfo);
      //         chatVisualCheckpointDone = true;
      //       }
      //       chatPromptsSucceeded++;
      //       console.log(`✅ Chat prompt succeeded: "${prompt}"`);
      //     } catch (e) {
      //       chatPromptsFailed++;
      //       WarningTracker.addWarning({
      //         type: 'VALIDATION_FAILED',
      //         context: `Chat prompt failed: ${prompt}`,
      //         impact: 'Chat validation incomplete',
      //         error: e instanceof Error ? e.message : String(e),
      //       });
      //     }
      //     await wait(2000);
      //   }
      //   console.log(`\n📊 Chat Prompts: ${chatPromptsSucceeded}/${chatPrompts.length} succeeded`);
      //   await exitChatMode(page);
      //   await wait(1000);

      //   // ── PHASE 9: Multimodality Modal Validation ───────────────────────
      //   WarningTracker.setPhase('PHASE 9: Multimodality Modal Validation');
      //   console.log(`\n${'▶'.repeat(30)}`);
      //   console.log(`PHASE 9: MULTIMODALITY MODAL VALIDATION`);
      //   console.log(`${'▶'.repeat(30)}\n`);
      //   try {
      //     await validateMultimodalityModal(page);
      //     console.log('✅ Multimodality modal validation passed');
      //   } catch (e) {
      //     throw new Error(`Multimodality modal validation failed: ${e instanceof Error ? e.message : e}`);
      //   }

      //   // ── PHASE 10: New Chat Button Validation ──────────────────────────
      //   WarningTracker.setPhase('PHASE 10: New Chat Button Validation');
      //   console.log(`\n${'▶'.repeat(30)}`);
      //   console.log(`PHASE 10: NEW CHAT BUTTON VALIDATION`);
      //   console.log(`${'▶'.repeat(30)}\n`);
      //   try {
      //     await enterChatMode(page);
      //     await validateNewChatButton(page);
      //     await exitChatMode(page);
      //     console.log('✅ New chat button validation passed');
      //   } catch (e) {
      //     WarningTracker.addWarning({
      //       type: 'VALIDATION_FAILED',
      //       context: 'New chat button validation failed',
      //       impact: 'New chat functionality may not work correctly',
      //       error: e instanceof Error ? e.message : String(e),
      //     });
      //     try { await exitChatMode(page); } catch {}
      //   }

      //   // ── Android-only: Background/Foreground Test ──────────────────────
      //   if (isAndroid && androidDevice) {
      //     WarningTracker.setPhase('Chat Background/Foreground Test');
      //     try {
      //       const bgFgQuery = 'Give me sales and order data for the last month';
      //       await enterChatMode(page);

      //       const newChatBtn = page.locator('[data-pw="new-chat-button"]').nth(1);
      //       if (await newChatBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      //         await newChatBtn.click();
      //         await page.waitForTimeout(1500);
      //       }

      //       const bgFgResponseIndex = await sendChatPrompt(page, bgFgQuery);
      //       await waitForAIResponse(page, 90000, bgFgResponseIndex);

      //       const messages = page.locator('[data-pw="ai-chat-message-assistant"]');
      //       const beforeCount = await messages.count();
      //       let beforeLength = 0;
      //       for (let i = 0; i < beforeCount; i++) {
      //         const content = await messages.nth(i).locator('[data-testid="ai-message-content"]').textContent().catch(() => '');
      //         beforeLength += content?.length || 0;
      //       }

      //       await androidDevice.shell('input keyevent 3');
      //       await wait(2000);
      //       await wait(5000);
      //       await androidDevice.shell(
      //         `am start -n ${ANDROID_APP_CONFIG.packageName}/${ANDROID_APP_CONFIG.activityName} -f 0x20000000`
      //       );
      //       await wait(3000);

      //       const afterCount = await messages.count();
      //       let afterLength = 0;
      //       for (let i = 0; i < afterCount; i++) {
      //         const content = await messages.nth(i).locator('[data-testid="ai-message-content"]').textContent().catch(() => '');
      //         afterLength += content?.length || 0;
      //       }

      //       if (afterCount < beforeCount || afterLength < beforeLength) {
      //         throw new Error('Chat data lost after background/foreground transition');
      //       }
      //       console.log('✅ Background/foreground test passed');
      //     } catch (e) {
      //       WarningTracker.addWarning({
      //         type: 'VALIDATION_FAILED',
      //         context: 'Background/foreground chat test failed',
      //         impact: 'Chat may not persist correctly when app is backgrounded',
      //         error: e instanceof Error ? e.message : String(e),
      //       });
      //     }
      //   }

      //   try {
      //     await exitChatMode(page);
      //     console.log('✅ Returned to home screen after bg/fg test');
      //   } catch (e) {
      //     const homeVisible = await page
      //       .locator('[data-pw="ask-follow-up-questions"]')
      //       .isVisible()
      //       .catch(() => false);
      //     if (!homeVisible) throw e;
      //   }

      //   // ── PHASE 11: Suggestion Chips Validation ─────────────────────────
      //   WarningTracker.setPhase('PHASE 11: Suggestion Chips Validation');
      //   console.log(`\n${'▶'.repeat(30)}`);
      //   console.log(`PHASE 11: SUGGESTION CHIPS VALIDATION`);
      //   console.log(`${'▶'.repeat(30)}\n`);

      //   await validateSuggestionChips(page);
      //   // await visualCheckpoint(page, 'suggestion-chips', testInfo);
      //   await testSuggestionChip(page, 0);
      //   await testSuggestionChip(page, 0);
      //   await testSuggestionChip(page, 1);
      //   await testSuggestionChip(page, 2);
      //   await exitChatMode(page);
      //   await wait(1000);

      //   // ── PHASE 12: HITL Chat Prompts ───────────────────────────────────
      //   WarningTracker.setPhase('PHASE 12: HITL Chat Prompts');
      //   console.log(`\n${'▶'.repeat(30)}`);
      //   console.log(`PHASE 12: HITL CHAT PROMPTS`);
      //   console.log(`${'▶'.repeat(30)}\n`);

      //   await enterChatMode(page);
      //   const hitlResults = await testChatHitlPrompts(page);
      //   const hitlPassed = hitlResults.filter((r: any) => r.passed).length;
      //   const hitlTotal = hitlResults.length;
      //   console.log(`\n📊 HITL Results: ${((hitlPassed / hitlTotal) * 100).toFixed(1)}% (${hitlPassed}/${hitlTotal})`);

      //   const hitlFailed = hitlResults.filter((r: any) => !r.passed);
      //   if (hitlFailed.length > 0) {
      //     const summary = hitlFailed.map((r: any) => `${r.promptId}: ${r.failureReason || 'Unknown'}`).join('\n  ');
      //     WarningTracker.addWarning({
      //       type: 'VALIDATION_FAILED',
      //       context: `HITL: ${hitlFailed.length}/${hitlTotal} failed`,
      //       impact: 'Some HITL widgets did not appear or actions were not completed',
      //       error: summary,
      //     });
      //     console.log(`⚠️  HITL warnings recorded: ${hitlFailed.length}/${hitlTotal} failed`);
      //   }

      //   try { await exitChatMode(page); } catch {}
      //   await wait(1000);

      //  // ── PHASE 13: Chat History Verification ───────────────────────────
      //   WarningTracker.setPhase('PHASE 13: Chat History Verification');
      //   console.log(`\n${'▶'.repeat(30)}`);
      //   console.log(`PHASE 13: CHAT HISTORY VERIFICATION`);
      //   console.log(`${'▶'.repeat(30)}\n`);

      //   await page.locator('[data-pw="v2-merchant-initial"]').click();
      //   await wait(2000);
      //   await validateChatHistory(page);
      //   // await visualCheckpoint(page, 'chat-history-sidebar', testInfo);

      //   try {
      //     if (await page.locator('[data-pw="ai-chat-header-back-button"]').isVisible()) {
      //       await page.locator('[data-pw="ai-chat-header-back-button"]').click();
      //     }
      //   } catch {}
      //   await wait(1000);

      //   // ── PHASE 14 & 15: Voice Mode (commented out in both repos) ──────
      //   // await enterVoiceModeWithValidation(page, androidDevice);
      //   // await validateVoiceUI(page);
      //   // await executeVoicePromptsWithLLMValidation(page, voicePrompts1);
      //   // await exitVoiceMode(androidDevice, page);

        // ── PHASE 16: Switch to Demo Mode ────────────────────────────────
        // WarningTracker.setPhase('PHASE 16: Switch to Demo Mode');
        // console.log(`\n${'▶'.repeat(30)}`);
        // console.log(`PHASE 16: SWITCH TO DEMO MODE`);
        // console.log(`${'▶'.repeat(30)}\n`);

        // await openSidebarAndSettings(page);
        // await toggleDemoMode(page, androidDevice, true);

        // try { await page.locator('[testid="settings-back-button"]').click(); await wait(1000); } catch {}
        // try { await page.locator('button[data-pw="v2-merchant-initial"]').click(); await wait(1000); } catch {}
        // await navigateToHomeScreen(page);

        // // ── PHASE 17: Acme Store UI Validation ───────────────────────────
        // WarningTracker.setPhase('PHASE 17: Acme Store UI Validation');
        // console.log(`\n${'▶'.repeat(30)}`);
        // console.log(`PHASE 17: ACME STORE UI VALIDATION`);
        // console.log(`${'▶'.repeat(30)}\n`);

        // await validateAcmeStoreDashboardCards(page);
        // // await visualCheckpoint(page, 'acme-store-dashboard', testInfo);

        // // ── PHASE 18: Acme Chat Mode - 3 Prompts ─────────────────────────
        // WarningTracker.setPhase('PHASE 18: Acme Chat Mode - 3 Prompts');
        // console.log(`\n${'▶'.repeat(30)}`);
        // console.log(`PHASE 18: ACME CHAT MODE - 3 PROMPTS`);
        // console.log(`${'▶'.repeat(30)}\n`);

        // await enterChatMode(page);

        // const acmeChatPrompts = [
        //   'What was my revenue last week?',
        //   'Show me trend analysis for the last month.',
        //   'How many orders were cancelled yesterday?',
        // ];

        // let acmeSucceeded = 0;
        // let acmeFailed = 0;
        // for (const prompt of acmeChatPrompts) {
        //   try {
        //     const responseIndex = await sendChatPrompt(page, prompt);
        //     await waitForAIResponse(page, 60000, responseIndex);
        //     await validateChatResponse(page, prompt, {
        //       evaluationCriteria: "answer the user's business query accurately and concisely",
        //       expectedKeywords: [],
        //       responseIndex,
        //     });
        //     acmeSucceeded++;
        //   } catch (e) {
        //     acmeFailed++;
        //     WarningTracker.addWarning({
        //       type: 'VALIDATION_FAILED',
        //       context: `Acme chat prompt failed: ${prompt}`,
        //       impact: 'Acme chat validation incomplete',
        //       error: e instanceof Error ? e.message : String(e),
        //     });
        //   }
        //   await wait(2000);
        // }
        // console.log(`\n📊 Acme Chat: ${acmeSucceeded}/${acmeChatPrompts.length} succeeded`);
        // await exitChatMode(page);

        // // ── PHASE 20: Switch Back to Original Merchant ────────────────────
        // WarningTracker.setPhase('PHASE 20: Switch Back to Original Merchant');
        // console.log(`\n${'▶'.repeat(30)}`);
        // console.log(`PHASE 20: SWITCH BACK TO ${TARGET_MERCHANT}`);
        // console.log(`${'▶'.repeat(30)}\n`);

        // await openSidebarAndSettings(page);
        // await toggleDemoMode(page, androidDevice, false);
        // await switchMerchantandShop(page, TARGET_MERCHANT, TARGET_SHOP_NAME, TARGET_SHOP_ID);
        // await wait(2000);


        // // ── PHASE 21: Verify Shop Persisted ──────────────────────────────
        // WarningTracker.setPhase('PHASE 21: Verify Shop Persisted');
        // console.log(`\n${'▶'.repeat(30)}`);
        // console.log(`PHASE 21: VERIFY SHOP PERSISTED`);
        // console.log(`${'▶'.repeat(30)}\n`);

        // try { await page.locator('[testid="settings-back-button"], [data-pw="back-button"]').first().click(); await wait(1000); } catch {}
        // try { await page.locator('button[data-pw="v2-merchant-initial"]').click(); await wait(1000); } catch {}

        // // ── PHASE 22: Home Screen Cross-Check ────────────────────────────
        // WarningTracker.setPhase('PHASE 22: Home Screen Cross-Check');
        // console.log(`\n${'▶'.repeat(30)}`);
        // console.log(`PHASE 22: HOME SCREEN CROSS-CHECK`);
        // console.log(`${'▶'.repeat(30)}\n`);

        // await navigateToHomeScreen(page);
        // await validateHomeScreen(page, ['[data-pw="v2-merchant-initial"]']);
        // await validateEssentialHomeScreenUI(page);

        // ── PHASE 23: Disconnect All Data Sources ────────────────────────
        // WarningTracker.setPhase('PHASE 23: Disconnect All Data Sources');
        // console.log(`\n${'▶'.repeat(30)}`);
        // console.log(`PHASE 23: DISCONNECT ALL DATA SOURCES`);
        // console.log(`${'▶'.repeat(30)}\n`);

        // await page.locator('[data-pw="v2-merchant-initial"]').click();
        // await wait(1000);
        // await page.locator('[testid="sidebar-v2-footer"]').click();
        // await wait(1000);

        // // await visualCheckpoint(page, 'data-sources-screen', testInfo);
        // await deleteSources(page, androidDevice);
        // await validateUIAfterDisconnection(page, androidDevice);

        // try { await page.locator('[testid="data-source-back-button"]').click(); await wait(500); } catch {}
        // try { await page.locator('[testid="settings-back-button"]').click(); await wait(500); } catch {}

        // //── PHASE 24: Data Source - Google ───────────────────────────────
        // WarningTracker.setPhase('PHASE 24: Data Source - Google');
        // console.log(`\n${'▶'.repeat(30)}`);
        // console.log(`PHASE 24: DATA SOURCE - GOOGLE`);
        // console.log(`${'▶'.repeat(30)}\n`);

        // await page.locator('[data-pw="v2-merchant-initial"]').click();
        // await wait(1000);
        // await page.locator('[testid="sidebar-v2-footer"]').click();
        // await wait(1000);
        // await page.locator('[testid="open-sources-list"]').click();
        // await wait(2000);

        // // await ensureGoogleConnected(page, androidDevice);

        // try { await page.locator('[testid="data-source-back-button"]').click(); await wait(500); } catch {}
        // try { await page.locator('[testid="settings-back-button"]').click(); await wait(500); } catch {}
        // await wait(5000);
        // await runDataSourcePrompts(page, DATA_SOURCE_SANITY_PROMPTS.google, 'Google');

        // // ── PHASE 25: Data Source - Meta ─────────────────────────────────
        // WarningTracker.setPhase('PHASE 25: Data Source - Meta');
        // console.log(`\n${'▶'.repeat(30)}`);
        // console.log(`PHASE 25: DATA SOURCE - META`);
        // console.log(`${'▶'.repeat(30)}\n`);

        // try { await page.locator('[data-pw="ai-chat-header-back-button"]').click(); await wait(500); } catch {}
        // await page.locator('[data-pw="v2-merchant-initial"]').click();
        // await wait(1000);
        // await page.locator('[testid="sidebar-v2-footer"]').click();
        // await wait(1000);
        // await page.locator('[testid="open-sources-list"]').click();
        // await wait(2000);

        // // await ensureMetaConnected(page, androidDevice);

        // try { await page.locator('[testid="data-source-back-button"]').click(); await wait(500); } catch {}
        // try { await page.locator('[testid="settings-back-button"]').click(); await wait(500); } catch {}
        // await wait(5000);
        // await runDataSourcePrompts(page, DATA_SOURCE_SANITY_PROMPTS.meta, 'Meta');

        // //── PHASE 26: Data Source - Shopify ──────────────────────────────
        // WarningTracker.setPhase('PHASE 26: Data Source - Shopify');
        // console.log(`\n${'▶'.repeat(30)}`);
        // console.log(`PHASE 26: DATA SOURCE - SHOPIFY`);
        // console.log(`${'▶'.repeat(30)}\n`);

        // try { await page.locator('[data-pw="ai-chat-header-back-button"]').click(); await wait(500); } catch {}
        // await page.locator('[data-pw="v2-merchant-initial"]').click();
        // await wait(1000);
        // await page.locator('[testid="sidebar-v2-footer"]').click();
        // await wait(1000);
        // await page.locator('[testid="open-sources-list"]').click();
        // await wait(2000);

        // await ensureShopifyConnected(page, androidDevice);

        // try { await page.locator('[testid="data-source-back-button"]').click(); await wait(500); } catch {}
        // try { await page.locator('[testid="settings-back-button"]').click(); await wait(500); } catch {}
        // await wait(1000);

        // // ── iOS-only PHASE: Bridge Functionality (base64 + clipboard) ────
        // if (isIOS) {
        //   WarningTracker.setPhase('PHASE iOS: Bridge Functionality');
        //   console.log(`\n${'▶'.repeat(30)}`);
        //   console.log(`PHASE iOS: BRIDGE BASE64 & CLIPBOARD TESTS`);
        //   console.log(`${'▶'.repeat(30)}\n`);
        //   try {
        //     // Dynamically import iOS bridge tests (only available when PLATFORM=ios)
        //     const { runBridgeTests } = await import('../bridge/bridge-functionality.spec.js');
        //     await runBridgeTests(page as any);
        //   } catch (e) {
        //     WarningTracker.addWarning({
        //       type: 'VALIDATION_FAILED',
        //       context: 'iOS Bridge functionality test failed',
        //       impact: 'Bridge base64/clipboard features may not work',
        //       error: e instanceof Error ? e.message : String(e),
        //     });
        //   }
        // }

        // ── PHASE 27: Final Logout ────────────────────────────────────────
        // WarningTracker.setPhase('PHASE 27: Final Logout');
        // console.log(`\n${'▶'.repeat(30)}`);
        // console.log(`PHASE 27: FINAL LOGOUT`);
        // console.log(`${'▶'.repeat(30)}\n`);

        // if (isAndroid && androidDevice) {
        //   await androidDevice.shell('echo "ADB connection check"');
        //   console.log('✅ ADB connection verified');
        // }

        // // performLogout: opens sidebar → clicks logout → confirms dialog →
        // // re-acquires WebView context on iOS
        // page = await performLogout(page, isIOS ? deviceManager : undefined);
        // await validateLogoutSuccess(page);

        // // Close sidebar after logout — home screen is behind it
        // const sidebarClose2 = page.locator('[data-pw="settings-back-button"]');
        // if (await sidebarClose2.isVisible()) {
        //   await sidebarClose2.click();
        //   console.log('✅ Sidebar closed after logout');
        //   await wait(1000);
        // }

        // await validateDemoModeUI(page);

        // ----- PHASE 27B: Demo Mode Chat Prompts (Logged Out) -----------------------------
    
        WarningTracker.setPhase('PHASE 27B: Demo Mode Chat Prompts (Logged Out)');
        console.log(`\n${'▶'.repeat(30)}`);
        console.log('PHASE 27B: DEMO MODE CHAT PROMPTS (LOGGED OUT)');
        console.log(`${'▶'.repeat(30)}\n`);

        try { await page.locator('[data-pw="ai-chat-header-back-button"]').click(); await wait(500); } catch {}

        const sanityDemoPrompts = DEMO_MODE_PROMPTS.slice(0, 8);
        const demoPromptResults = await executeAllDemoPrompts(page, sanityDemoPrompts);
        const { passedCount, failedCount } = printDemoTestSummary(demoPromptResults);

        if (failedCount > 0) {
          const failedPrompts = demoPromptResults
        .filter((result) => !result.passed)
        .map((result) => `"${result.prompt}" - ${result.reason}`);

        WarningTracker.addWarning({
          type: 'VALIDATION_FAILED',
          context: `Demo mode chat prompts (logged out): ${failedCount} prompt(s) failed`,
          impact: failedPrompts.join('\n')
          });
        }

        console.log(`✅ Demo mode chat prompts done - ${passedCount}/${demoPromptResults.length} passed`);
        WarningTracker.printSummary();


        // ── TEST COMPLETE ────────────────────────────────────────────────
        console.log(`\n${'='.repeat(60)}`);
        console.log(`✅ SANITY TEST COMPLETED SUCCESSFULLY!`);
        console.log(`${'='.repeat(60)}\n`);

        WarningTracker.printSummary();
      } catch (error) {
        testFailed = true;
        console.log(`\n${'❌'.repeat(30)}`);
        console.log(`❌ SANITY TEST FAILED!`);
        console.log(`${'❌'.repeat(30)}\n`);
        console.log(`Error: ${error instanceof Error ? error.message : String(error)}`);

        if (androidDevice && page) {
          await captureFailureScreenshot(androidDevice, 'sanity-full-flow', error, testInfo);
        }

        throw error;
      } finally {
        console.log('\n🧹 Running test cleanup...');

        if (stopKeepAwakeMonitor) {
          stopKeepAwakeMonitor();
          console.log('✅ Stopped device keep-awake monitor');
        }

        if (isAndroid && androidDevice) {
          await androidDevice.shell('svc power stayon false').catch(() => {});
          await androidDevice.shell('settings put system screen_off_timeout 1800000').catch(() => {});
          console.log('🔆 Device screen timeout restored');

          if (videoPath && timestamp) {
            try {
              const localVideoPath = await stopScreenRecording(androidDevice, videoPath, 'sanity-full-flow', timestamp);
              if (localVideoPath) {
                await testInfo.attach('screen-recording', { path: localVideoPath, contentType: 'video/mp4' });
              }
            } catch (e) {
              console.log('⚠️ Failed to stop/pull screen recording:', e);
            }
          }
        }

        if (testFailed) await openPlaywrightReport();
      }
    }
  );
});
