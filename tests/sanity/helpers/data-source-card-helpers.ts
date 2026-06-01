/**
 * Data Source Card Behavior Helpers
 *
 * Validates two behaviours:
 * 1. The data source card has no close/dismiss button (non-dismissible)
 * 2. The data source card is hidden when demo mode is active
 *
 * Works with both Playwright Page (Android) and the WebdriverIO Page proxy (iOS).
 */

import type { Page } from '@playwright/test';
import { wait } from '../../utils/element-helpers.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare const document: any;

/**
 * Validates that the data source card (login-prompt-card) has no close/dismiss button.
 * Should be called when the user has no connected data sources and is NOT in demo mode.
 *
 * The check is soft: if the card is not visible (e.g. sources already connected), it
 * logs a notice and returns without failing.
 */
export async function validateDataSourceCardNonDismissible(page: Page): Promise<void> {
  console.log('\n🔍 Checking data source card has no close/dismiss button...');

  let isCardVisible = false;
  try {
    isCardVisible = await (page as any).locator('[data-pw="login-prompt-card"]').isVisible();
  } catch {
    isCardVisible = false;
  }

  if (!isCardVisible) {
    console.log(
      'ℹ️ Data source card not visible — user likely has connected sources or is in demo mode. Skipping close button assertion.'
    );
    return;
  }

  console.log('✅ Data source card is visible — verifying no close/dismiss button exists');

  const hasCloseByAriaLabel: boolean = await (page as any).evaluate(() => {
    const card = document.querySelector('[data-pw="login-prompt-card"]');
    if (!card) return false;
    const btn = card.querySelector('button[aria-label="close"]');
    return btn !== null && btn.offsetParent !== null;
  });

  if (hasCloseByAriaLabel) {
    throw new Error('Found an unexpected close button (aria-label="close") inside login-prompt-card');
  }

  const hasClosePluginCard: boolean = await (page as any).evaluate(() => {
    const card = document.querySelector('[data-pw="login-prompt-card"]');
    if (!card) return false;
    return card.querySelector('[data-pw="close-plugin-card"]') !== null;
  });

  if (hasClosePluginCard) {
    throw new Error('Found an unexpected [data-pw="close-plugin-card"] inside login-prompt-card');
  }

  const hasDismissButton: boolean = await (page as any).evaluate(() => {
    const card = document.querySelector('[data-pw="login-prompt-card"]');
    if (!card) return false;
    const btn = card.querySelector('button[aria-label="dismiss"]');
    return btn !== null && btn.offsetParent !== null;
  });

  if (hasDismissButton) {
    throw new Error('Found an unexpected dismiss button (aria-label="dismiss") inside login-prompt-card');
  }

  console.log('✅ No close/dismiss button found inside login-prompt-card — fix verified');

  const hasDescription: boolean = await (page as any).evaluate(() => {
    const el = document.querySelector('[data-testid="plugin-description"]');
    return el !== null && el.offsetParent !== null;
  });

  if (hasDescription) {
    console.log('✅ Plugin description visible — card is in the logged-in / no-sources state');
  }
}

/**
 * Validates that the data source card is hidden when demo mode is active.
 * Should be called after demo mode has been enabled and the home screen has loaded.
 */
export async function validateDataSourceCardHiddenInDemoMode(page: Page): Promise<void> {
  console.log('\n🔍 Verifying data source card is hidden in demo mode...');

  await wait(1000);

  const isCardVisible: boolean = await (page as any).evaluate(() => {
    const card = document.querySelector('[data-pw="login-prompt-card"]');
    return card !== null && card.offsetParent !== null;
  });

  if (isCardVisible) {
    throw new Error('Data source card (login-prompt-card) is visible in demo mode but should be hidden');
  }

  console.log('✅ Data source card is NOT visible in demo mode — fix verified');
}
