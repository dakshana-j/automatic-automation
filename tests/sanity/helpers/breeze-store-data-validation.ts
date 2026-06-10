/**
 * Breeze Store Data Validation Helpers
 * Handles validation for installbzplugin merchant and allow plugin shop UI
 */

import { Page, expect } from '@playwright/test';
import { isIOS } from '../../config/platform.config.js';
import { expectVisible, expectContains, expectEnabled, expectTextInDOM } from './ios-safe-expect.js';
import { clickElement } from '../../utils/element-helpers.js';
import {
  BREEZE_CARDS,
  validateDateDisplay,
  validateReloadButton,
  validateDetailedCard,
  validateSimpleCard,
  validateExtendedCard,
  validateInputElements,
  validateEssentialHomeScreenUI
} from './breeze-store-ui-elements';

/**
 * Validate home screen key elements
 * @param page - WebView Page
 * @param expectedElements - Array of testid strings or selectors
 */
export async function validateHomeScreen(
  page: Page,
  expectedElements?: string[]
): Promise<void> {
  console.log('\n🏠 Validating home screen...');

  // Add a small buffer to ensure page is stable after login completes
  await page.waitForTimeout(1000);

  // Simple direct check like other working tests
  await expectVisible(page, '[data-pw="v2-merchant-initial"]');
  console.log('✅ Sidebar toggle visible - home screen confirmed');

  // Validate "Ask AI" input
  await expectVisible(page, 'input[placeholder="Ask AI about anything..."], [data-pw="ask-follow-up-questions"]');
  console.log('✅ Ask AI input visible');

  // Validate greeting elements if provided
  if (expectedElements) {
    for (const selector of expectedElements) {
      await expectVisible(page, selector);
      console.log(`✅ Element visible: ${selector}`);
    }
  }

  console.log('✅ Home screen validation complete');
}

/**
 * Validate sidebar is open and contains expected elements
 * @param page - WebView Page
 */
export async function validateSidebarOpen(page: Page): Promise<void> {
  console.log('\n📋 Validating sidebar is open...');

  await expectVisible(page, '[data-pw="sidebar-v2-toggle"]');
  console.log('✅ Sidebar toggle visible');

  await expectVisible(page, '[testid="sidebar-v2-logo"]');
  console.log('✅ Sidebar logo visible');

  await expectVisible(page, '[testid="sidebar-v2-footer"]');
  console.log('✅ Sidebar footer visible');
}

/**
 * Validate metric cards are visible
 * @param page - WebView Page
 */
export async function validateMetricCards(page: Page): Promise<void> {
  console.log('\n📊 Validating metric cards...');

  const cardSelectors = [
    'Order success rate',
    'Processed amount',
    'Prepaid share',
    'Transaction failures',
    'Avg ticket size',
    'Total sales',
    'Total orders',
    'Conversion rate',
    'Payment success rate',
    'Average order value'
  ];

  for (const cardTitle of cardSelectors) {
    if (isIOS) {
      const found = await (page as any).evaluate((txt: string) => {
        return Array.from(document.querySelectorAll('*')).some(
          e => ((e as HTMLElement).innerText || e.textContent || '').includes(txt)
        );
      }, cardTitle) as boolean;
      if (!found) throw new Error(`Card not found: ${cardTitle}`);
    } else {
      await expect(page.locator(`text=${cardTitle}`).first()).toBeVisible();
    }
    console.log(`✅ Card visible: ${cardTitle}`);
  }

  console.log(`✅ Metric card validation passed`);
}

/**
 * Validate chat history exists in sidebar
 * @param page - WebView Page
 */
export async function validateChatHistory(page: Page): Promise<void> {
  console.log('\n📜 Validating chat history sidebar...');

  // ── Sidebar outer container ──────────────────────────────────────────
  await expectVisible(page, '[data-pw="sidebar-v2-outer"]');
  console.log('  ✅ Sidebar outer container visible');

  // ── Nav buttons ──────────────────────────────────────────────────────
  await expectVisible(page, '[data-pw="sidebar-v2-new-chat"]');
  console.log('  ✅ New Chat button visible');

  await expectVisible(page, '[data-pw="sidebar-v2-nav-chats"]');
  console.log('  ✅ Chats nav button visible');

  await expectVisible(page, '[data-pw="sidebar-v2-nav-reports"]');
  console.log('  ✅ Reports nav button visible');

  await expectVisible(page, '[data-pw="sidebar-v2-nav-signals"]');
  console.log('  ✅ Signals nav button visible');

  // ── Chat history section ─────────────────────────────────────────────
  // History renders when sidebar is open and recentConversations.length > 0
  // Do NOT click the nav button — it calls closeSidebarOnMobile() and hides the sidebar
  await page.waitForTimeout(1500);
  const historyExists = await (page as any).evaluate(() =>
    !!document.querySelector('[data-pw="sidebar-v2-outer-history"]')
  );
  if (!historyExists) throw new Error('Chat history section not found in DOM');
  console.log('  ✅ Chat history section visible');

  const conversations = page.locator('[data-pw="sidebar-v2-outer-conversation"]');
  const count = await conversations.count();

  if (count > 0) {
    console.log(`  ✅ Found ${count} conversation(s) in history`);

    // Validate each conversation item has non-empty text
    for (let i = 0; i < Math.min(count, 5); i++) {
      const text = await conversations.nth(i).textContent();
      if (!text || text.trim().length === 0) {
        throw new Error(`Conversation item ${i} has empty text`);
      }
      console.log(`  ✅ Conversation ${i + 1}: "${text.trim().substring(0, 50)}"`);
    }

    // Click first conversation to verify it opens
    await conversations.nth(0).click();
    await page.waitForTimeout(3500);
    console.log('  ✅ Opened latest conversation');

    await expectVisible(page, '[data-pw="ai-chat-header-back-button"]');
    console.log('  ✅ Chat header back button visible');

    await expectVisible(page, '[data-pw="ai-chat-header"]');
    console.log('  ✅ Chat header visible');

    await expectVisible(page, '[data-pw="ask-follow-up-questions"]');
    await expectEnabled(page, '[data-pw="ask-follow-up-questions"]');
    console.log('  ✅ Ask AI input visible and enabled');

    // Verify chat has AI response content (not empty)
    const aiResponses = page.locator('[data-pw="ai-chat-message-assistant"]');
    const responseCount = await aiResponses.count();
    if (responseCount > 0) {
      const responseText = await aiResponses.nth(responseCount - 1).innerText();
      if (responseText && responseText.trim().length > 0) {
        console.log(`  ✅ Chat has ${responseCount} AI response(s) with content`);
        console.log(`  📄 Response preview: "${responseText.substring(0, 80)}..."`);
      } else {
        throw new Error('Chat history response is empty');
      }
    } else {
      throw new Error('No AI responses found in chat history');
    }
  } else {
    console.log('  ⚠️ No chat history found');
  }
}

/**
 * Validate logout was successful (back to demo mode)
 * @param page - WebView Page (may be a freshly re-acquired iOS proxy)
 */
export async function validateLogoutSuccess(page: Page): Promise<void> {
  console.log('\n✅ Validating logout success...');

  if (isIOS) {
    // On iOS the WKWebView reloads the React app after logout.
    // Wait for the DOM to stabilise: poll until document.readyState === 'complete'
    // and at least one element is present, before checking for our target text.
    const deadline = Date.now() + 10000;
    while (Date.now() < deadline) {
      try {
        const ready = await (page as any).evaluate(() => document.readyState) as string;
        if (ready === 'complete') break;
      } catch { /* context not ready yet — retry */ }
      await new Promise(r => setTimeout(r, 500));
    }

    // Poll for "Log in now!" text anywhere in the DOM (textContent, not innerText,
    // so hidden/transitioning elements are still matched).
    await expectTextInDOM(page, 'Log in now!', 20000);
  } else {
    await expect(page.locator('text=Log in now!').first()).toBeVisible({ timeout: 20000 });
  }
  console.log('✅ Log in now! button visible - logout successful');
}

/**
 * Comprehensive Breeze store dashboard validation
 * Validates all cards and UI elements with detailed testid checks
 */
export async function validateBreezeDashboardCards(page: Page): Promise<void> {
  console.log('\n🏪 BREEZE STORE DASHBOARD VALIDATION');
  console.log('='.repeat(50));

  // 1. Validate date display
  // await validateDateDisplay(page);

  // 2. Validate reload button
  await validateReloadButton(page);

  // Wait for dashboard cards to load
  await page.waitForTimeout(3000);

  // 3. Validate all cards
  for (const cardConfig of BREEZE_CARDS) {
    if (cardConfig.type === 'detailed') {
      await validateDetailedCard(page, cardConfig);
    } else if (cardConfig.type === 'simple') {
      await validateSimpleCard(page, cardConfig);
    } else if (cardConfig.type === 'extended') {
      await validateExtendedCard(page, cardConfig);
    }
  }

  // 4. Validate input elements
  await validateInputElements(page);

  // Summary
  console.log('\n' + '='.repeat(50));
  console.log('✅ All Breeze store validations passed!');
  console.log('='.repeat(50));
}

/**
 * Export essential home screen UI validation for quick cross-checks
 */
export { validateEssentialHomeScreenUI };
