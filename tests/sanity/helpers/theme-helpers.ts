/**
 * Theme Helper Functions
 * Utilities for managing and ensuring theme state
 */

import { Page, expect } from '@playwright/test';
import { expectVisible } from './ios-safe-expect.js';

/**
 * Ensures Classy theme is active before running validations
 * Checks current theme and switches to Classy if needed
 */
export async function ensureClassyTheme(page: Page): Promise<void> {
  console.log('\n🎨 Ensuring Classy theme is active...');
  
  // Check if Classy UI is already visible
  const classyContainer = page.locator('[data-pw="Total sales-main-container"]');
  if (await classyContainer.isVisible()) {
    console.log('✅ Classy theme already active');
    return;
  }
  
  console.log('🔄 Classy theme not detected, switching now...');

  await page.locator('[data-pw="v2-merchant-initial"]').click();
  await page.waitForTimeout(500);
  await page.locator('[data-pw="sidebar-v2-footer"]').nth(0).click();
  await page.waitForTimeout(500);
  // Open vibe modal
  const vibeLabel = page.locator('[data-pw="vibe-label"]');
  if (await vibeLabel.isVisible()) {
    await vibeLabel.click();
    await page.waitForTimeout(500);
  } else {
    // Fallback: find Vibe button via evaluate (getByRole not available on iOS proxy)
    await (page as any).evaluate(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(b => /^Vibe /i.test(b.innerText || b.textContent || ''));
      (btn as HTMLButtonElement | undefined)?.click();
    });
    await page.waitForTimeout(500);
  }
  
  await expectVisible(page, '[data-pw="vibes-list"]');
  console.log('  🎨 Vibe modal opened');
  
  // Select Classy theme
  const classyOption = page.locator('[data-pw="vibe-option-classy"]');
  await expectVisible(page, '[data-pw="vibe-option-classy"]');
  
  await classyOption.click();
  await page.waitForTimeout(300);
  
  const selectBtn = page.locator('[data-pw="select-vibe-button"]');
  await selectBtn.click();
  await page.waitForTimeout(2000); // Wait for theme to apply
  
  console.log('  ✅ Classy theme selected');
  
  // Verify Classy UI is now active
  await expectVisible(page, '[data-pw="Total sales-main-container"]');
  console.log('✅ Successfully switched to Classy theme');
}

/**
 * Checks if Classy theme is currently active
 */
export async function isClassyThemeActive(page: Page): Promise<boolean> {
  const classyContainer = page.locator('[data-pw="Total sales-main-container"]');
  return await classyContainer.isVisible();
}

/**
 * Checks if Breezy theme is currently active
 */
export async function isBreezyThemeActive(page: Page): Promise<boolean> {
  const breezyWrapper = page.locator('[data-pw="v2-dandelion-wrapper"]');
  return await breezyWrapper.isVisible();
}
