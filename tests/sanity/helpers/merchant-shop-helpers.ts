/**
 * Merchant & Shop Switching Helpers
 * Handles merchant and shop selection logic for sanity tests
 */

import { Page, expect } from '@playwright/test';
import { isVisible, clickElement, wait } from '../../utils/element-helpers.js';
import { expectVisible, expectContains } from './ios-safe-expect.js';
import { openSidebarAndSettings as openSidebarAndSettingsHardened } from './ios-click-helpers.js';

/**
 * Switch to a specific merchant and shop
 * @param page - WebView Page
 * @param merchantName - Merchant ID (e.g., 'installbzplugin', 'awsprod')
 * @param shopName - Shop name (e.g., 'allow plugin shop', 'awsprodstore'). If not provided, selects first available store.
 */
export async function switchMerchantandShop(
  page: any,
  merchantName: string,
  shopName?: string,
  shopId?: string,
  options?: { shopAutoSelected?: boolean }
): Promise<void> {
  console.log(`\n🔄 Switching to merchant: ${merchantName}${shopName ? `, shop: ${shopName}` : ''}${shopId ? `, shopId: ${shopId}` : ''}`);

  // Open merchant list
  await page.locator('[data-pw="open-sources-list"]').click();
  await page.locator('[data-pw="view-Juspay-details"]').click();
  await expectContains(page, '[data-pw="manage-juspay-modal"]', 'Manage Juspay');
  await expectVisible(page, '[data-pw="close-manage-juspay"]');

  await expectContains(page, '[data-pw="merchant-ids-label"]', 'MERCHANT IDS');
  await expectVisible(page, '[data-pw="manage-juspay-merchant"]');
  await expectContains(page, '[data-pw="select-store-label"]', 'SELECT STORE');
  await expectVisible(page, '[data-pw="manage-juspay-store"]');
  await expectVisible(page, '[data-pw="manage-juspay-done-button"]');

// Select merchant by name (dynamic)
  const currentMerchantText = await page.locator('[data-pw="manage-juspay-merchant"]').textContent();
    // Get the current store name from the text content  
  let currentStoreText = await page.locator('[data-pw="manage-juspay-store"]').textContent();
  if(currentMerchantText.includes(merchantName) && currentStoreText.includes(shopName)) {
    // Already on the correct merchant and store
    await page.locator('[data-pw="manage-juspay-done-button"]').click();
    await page.locator('[data-pw="data-source-back-button"]').click();
    await page.locator('[data-pw="settings-back-button"]').click();
    // await page.locator('[data-pw="sidebar-v2-toggle"]').click();
    return;
  }
   if(!currentMerchantText.includes(merchantName)) {
  await wait(5000);
  await expectVisible(page, '[data-pw="manage-juspay-merchant"]');
  await clickElement(page, '[data-pw="manage-juspay-merchant"]');
  await wait(2000);
  await expectContains(page, '[data-pw="merchant-ids-label"]', 'MERCHANT IDS');
  await expectVisible(page, '[data-pw="merchant-list"]');
  await page.locator(`[data-pw="mid-${merchantName}"]`).first().click();
  await page.locator('[data-pw="select-merchant-button"]').click();
  await page.waitForTimeout(3000);
  await page.locator('[data-pw="view-Juspay-details"]').click();
  }

  await expectContains(page, '[data-pw="select-store-label"]', 'SELECT STORE');
  
  currentStoreText = await page.locator('[data-pw="manage-juspay-store"]').textContent();
  console.log(currentStoreText);
  console.log(shopName);
  
  if(!currentStoreText.includes(shopName)) {
    if (options?.shopAutoSelected) {
      // When merchant selection auto-selects the shop, wait for it instead of opening the shop selector
      try {
        await expectContains(page, '[data-pw="manage-juspay-store"]', shopName, 0, 5000);
        console.log(`✅ Shop "${shopName}" was auto-selected after merchant selection`);
      } catch {
        // Shop was not auto-selected, fall back to manual selection
        console.log(`🔄 Shop "${shopName}" not auto-selected, selecting manually...`);
        await page.locator('[data-pw="manage-juspay-store"]').click();
        await expectContains(page, '[data-pw="shop-selector-modal-header"]', 'Select Store', 0);
        await expectVisible(page, '[data-pw="close-shop-selector"]');
        await expectVisible(page, '[data-pw="stores-list"]');
        await page.waitForTimeout(2000);

        const shopDataPw = shopId.replace(/\s+/g, '-');
        await page.locator(`[data-pw="store-${shopDataPw}"]`).click();

        await page.waitForTimeout(2000);
        await page.locator('[data-pw="select-shop-button"]').click();
        await page.waitForTimeout(2000);
        await page.locator('[data-pw="view-Juspay-details"]').click();
      }
    } else {
      // Default: open shop selector and pick manually
      await page.locator('[data-pw="manage-juspay-store"]').click();
      await expectContains(page, '[data-pw="shop-selector-modal-header"]', 'Select Store', 0);
      await expectVisible(page, '[data-pw="close-shop-selector"]');
      await expectVisible(page, '[data-pw="stores-list"]');
      await page.waitForTimeout(2000);

      const shopDataPw = shopId.replace(/\s+/g, '-');
      await page.locator(`[data-pw="store-${shopDataPw}"]`).click();

      await page.waitForTimeout(2000);
      await page.locator('[data-pw="select-shop-button"]').click();
      await page.waitForTimeout(2000);
      await page.locator('[data-pw="view-Juspay-details"]').click();
    }
  }

  expect(await page.locator('[data-pw="manage-juspay-merchant"]').textContent()).toContain(merchantName);
  expect(await page.locator('[data-pw="manage-juspay-store"]').textContent()).toContain(shopName);

  // Wait for the Done button to be visible and stable before clicking.
  // The shop-list above it can still be animating/re-rendering right after
  // selection, causing the button to shift and detach momentarily.
  await page.locator('[data-pw="manage-juspay-done-button"]').waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForTimeout(1500); // extra settle time for animation to finish
  await page.locator('[data-pw="manage-juspay-done-button"]').click();
  await page.locator('[data-pw="data-source-back-button"]').click();
  await page.locator('[data-pw="settings-back-button"]').click();

  await page.waitForTimeout(2000);
  console.log(`✅ Switched to merchant: ${merchantName}`);
}

/**
 * Open sidebar and navigate to settings
 * @param page - WebView Page
 */
export async function openSidebarAndSettings(
  page: any
): Promise<void> {
  // Delegate to the hardened version that polls for each element before clicking
  return openSidebarAndSettingsHardened(page);
}

/**
 * Open settings and navigate to data sources with selector fallbacks.
 * Works for both Android (Playwright Page) and iOS (WebdriverIO Browser).
 * @param driver - Page or WebdriverIO Browser
 */
export async function openDataSourcesFromSettings(driver: any): Promise<void> {
  await openSidebarAndSettings(driver);
  await wait(1000);

  const sourceSelectors = [
    '[data-pw="open-sources-list"]',
    '[testid="open-sources-list"]',
  ];

  let opened = false;
  for (const selector of sourceSelectors) {
    try {
      const visible = await isVisible(driver, selector);
      if (visible) {
        await clickElement(driver, selector);
        console.log(`ℹ️ Opened data sources via: ${selector}`);
        opened = true;
        break;
      }
    } catch {
      // Try next selector
    }
  }

  if (!opened) {
    throw new Error('No elements found for data sources entry: open-sources-list (testid/data-pw)');
  }

  await wait(2000);
}
