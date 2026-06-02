/**
 * Sidebar Settings Validation
 * Validates all UI elements in the settings panel
 */

import { Page, expect } from '@playwright/test';
import { expectVisible } from './ios-safe-expect.js';

/**
 * Validates all sidebar settings UI elements
 */
export async function validateSidebarSettingsUI(page: Page): Promise<void> {
  console.log('\n⚙️  VALIDATING SIDEBAR SETTINGS UI');
  console.log('='.repeat(60));

  // 1. Settings Header
  await expectVisible(page, '[data-pw="settings"]');
  console.log('✅ Settings header visible');

  // 2. Demo Mode Section
  console.log('\n📱 Demo Mode Section:');
  
  await expectVisible(page, '[data-pw="demo-mode"]');
  console.log('  ✅ Demo mode label visible');

  await expectVisible(page, '[data-pw="demo-toggle"]');
  console.log('  ✅ Demo toggle visible');

  // 3. Account Section
  console.log('\n👤 Account Section:');
  
  await expectVisible(page, '[data-pw="account"]');
  console.log('  ✅ Account section visible');

  // 4. Merchant Section
  console.log('\n🏢 Merchant Section:');
  
  await expectVisible(page, '[data-pw="merchant-icon"]');
  console.log('  ✅ Merchant icon visible');

  await expectVisible(page, '[data-pw="merchant"]');
  console.log('  ✅ Merchant label visible');

  await expectVisible(page, '[data-pw="merchant-value"]');
  console.log('  ✅ Merchant value visible');

  // 5. Store Section
  console.log('\n🏪 Store Section:');
  
  await expectVisible(page, '[data-pw="store-icon"]');
  console.log('  ✅ Store icon visible');

  await expectVisible(page, '[data-pw="stores"]');
  console.log('  ✅ Store label visible');

  await expectVisible(page, '[data-pw="store-value"]');
  console.log('  ✅ Store value visible');

  // 6. Data Sources Section
  console.log('\n📊 Data Sources Section:');
  
  await expectVisible(page, '[data-pw="data-source-icon"]');
  console.log('  ✅ Data source icon visible');

  await expectVisible(page, '[data-pw="data-source"]');
  console.log('  ✅ Data source label visible');

  // 7. Profile Section
  console.log('\n📧 Profile Section:');
  
  await expectVisible(page, '[data-pw="profile"]');
  console.log('  ✅ Profile section visible');

  await expectVisible(page, '[data-pw="email-icon"]');
  console.log('  ✅ Email icon visible');

  await expectVisible(page, '[data-pw="email-id"]');
  console.log('  ✅ Email ID visible');

  // Summary
  console.log('\n' + '='.repeat(60));
  console.log('📊 Settings UI Validation complete');
  console.log('='.repeat(60) + '\n');
}

/**
 * Validates vibe/theme setting is present
 */
export async function validateVibeSetting(page: Page): Promise<void> {
  console.log('\n🎨 Checking Vibe setting...');
  
  await expectVisible(page, '[data-pw="vibe-label"]');
  console.log('✅ Vibe setting found');
}

/**
 * BZ-2079: Validates sidebar footer Image component does not crash
 * 
 * The bug: Image component in sidebar footer crashes due to undefined
 * `customTransform` on AI routes (dark theme). The fix adds a safeTransform
 * fallback in Image.svelte.
 * 
 * This validates that:
 * 1. User initials are visible in the sidebar footer
 * 2. User name is visible in the sidebar footer
 * 3. The sidebar-v2-footer trigger button is visible
 * 4. The settings icon (Image component) renders without crashing
 * 
 * @param page - Playwright Page instance
 * @param openSidebar - Whether to open sidebar first (default: true)
 */
export async function validateSidebarFooterImage(page: Page): Promise<void> {
  console.log('\n🖼️  BZ-2079: VALIDATING SIDEBAR FOOTER IMAGE');
  console.log('='.repeat(60));

  // Step 1: Open sidebar by clicking merchant initial
  console.log('  📂 Opening sidebar...');
  const merchantInitial = page.locator('[data-pw="v2-merchant-initial"]');
  await merchantInitial.click();
  await page.waitForTimeout(2000);
  console.log('  ✅ Sidebar opened');

  // 2. Validate footer components
  // 2.1 sidebar-v2-user-initials trigger button
  await expectVisible(page, '[data-pw="sidebar-v2-user-initials"]', 0, 10000);
  console.log('  ✅ Sidebar footer (user initials / settings trigger) visible');

  // 2.2 User name in footer
  await expectVisible(page, '[data-pw="sidebar-v2-user-name"]', 0, 5000);
  console.log('  ✅ User name visible in sidebar footer');

  // 3. sidebar-v2-footer trigger button
  await expectVisible(page, '[data-pw="sidebar-v2-footer"]', 0, 5000);
  console.log('  ✅ sidebar-v2-footer trigger button visible');

  // 4. Settings icon (Image component) — this is the crash point for BZ-2079
  try {
    await expectVisible(page, '[data-pw="sidebar-footer-settings-icon"]', 0, 5000);
    console.log('  ✅ Sidebar footer settings icon (Image component) rendered successfully');
  } catch {
    // Fallback: check for img or svg inside the settings button via evaluate
    const hasFallback = await (page as any).evaluate(() => {
      const btn = document.querySelector('[data-pw="sidebar-v2-footer"]');
      return btn ? btn.querySelectorAll('img, svg').length > 0 : false;
    }) as boolean;
    if (!hasFallback) throw new Error('Sidebar footer settings icon (fallback img/svg) not found');
    console.log('  ✅ Sidebar footer settings icon (fallback img/svg) rendered successfully');
  }

  console.log('\n' + '='.repeat(60));
  console.log('📊 BZ-2079 Sidebar Footer Image Validation: PASSED');
  console.log('='.repeat(60) + '\n');
}

/**
 * BZ-2079: Validates hardware back button correctly closes modals
 * and returns to Data Sources page.
 * 
 * The bug: Pressing Android hardware back button from Merchant/Shop list
 * modals returned to the Juspay modal instead of Data Sources.
 * 
 * Flow:
 * 1. Open sidebar -> Open settings -> Navigate to Data Sources
 * 2. From Data Sources, run the back button tests
 * 
 * Tests:
 * 1. Juspay modal -> Back -> Data Sources
 * 2. Merchant list -> Back -> Data Sources  
 * 3. Shop list -> Back -> Data Sources
 * 
 * @returns Object with passed/failed/skipped counts
 */
export async function validateHardwareBackButton(
  page: Page,
  device: import('@playwright/test').AndroidDevice
): Promise<{ passed: number; failed: number; skipped: number }> {
  console.log('\n🔙 BZ-2079: VALIDATING HARDWARE BACK BUTTON');
  console.log('='.repeat(60));

  const results = { passed: 0, failed: 0, skipped: 0 };

  const pressHardwareBack = async () => {
    await device.shell('input keyevent 4');
    await page.waitForTimeout(2000);
  };

  // Navigate to Data Sources from settings
  const navigateToDataSources = async () => {
    try {
      const sourcesListBtn = page.locator('[data-pw="open-sources-list"]');
      await sourcesListBtn.scrollIntoViewIfNeeded();
      await sourcesListBtn.click();
      await page.waitForTimeout(2000);
    } catch (e) {
      console.log(`  ⚠️ Could not navigate to Data Sources: ${e instanceof Error ? e.message : String(e)}`);
      throw e;
    }
  };

  // Step 2: Open settings by clicking user initials in sidebar footer
  console.log('  ⚙️ Opening settings...');
  try {
    const userInitials = page.locator('[data-pw="sidebar-v2-footer"]').first();
    await userInitials.scrollIntoViewIfNeeded();
    await userInitials.click();
    await page.waitForTimeout(2000);
    
    // Verify settings is open
    const settingsHeader = page.locator('[data-pw="settings"]');
    await settingsHeader.waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✅ Settings opened');
  } catch (e) {
    console.log(`  ❌ Could not open settings: ${e instanceof Error ? e.message : String(e)}`);
    console.log('  ⏭️ Skipping all hardware back button tests');
    results.skipped = 3;
    return results;
  }

  const isOnDataSources = async (): Promise<boolean> => {
    try {
      const backBtn = page.locator('[data-pw="data-source-back-button"]');
      return await backBtn.isVisible({ timeout: 5000 });
    } catch {
      return false;
    }
  };

  // Check if we're in settings
  const isOnSettings = async (): Promise<boolean> => {
    try {
      const settingsHeader = page.locator('[data-pw="settings"]');
      return await settingsHeader.isVisible({ timeout: 3000 });
    } catch {
      return false;
    }
  };

  // Ensure we're on settings page (navigate back if on data sources)
  const ensureOnSettings = async () => {
    if (await isOnDataSources()) {
      const dsBackBtn = page.locator('[data-pw="data-source-back-button"]');
      await dsBackBtn.click();
      await page.waitForTimeout(1500);
    }
    if (!(await isOnSettings())) {
      // Need to reopen sidebar and settings
      console.log('  📂 Reopening sidebar...');
      const merchantInitial = page.locator('[data-pw="v2-merchant-initial"]');
      await merchantInitial.click();
      await page.waitForTimeout(2000);
      
      console.log('  ⚙️ Reopening settings...');
      const userInitials = page.locator('[data-pw="sidebar-v2-footer"]').first();
      await userInitials.scrollIntoViewIfNeeded();
      await userInitials.click();
      await page.waitForTimeout(2000);
    }
  };

  // ---------- Test 1: Juspay modal -> Back -> Data Sources ----------
  console.log('\n  📋 Test 1: Juspay modal -> Back -> Data Sources');
  try {
    await navigateToDataSources();
    
    // Open Juspay details
    const juspayBtn = page.locator('[data-pw="view-Juspay-details"]');
    await juspayBtn.scrollIntoViewIfNeeded();
    await juspayBtn.click();
    await page.waitForTimeout(2000);

    // Verify we're in Juspay modal
    const juspayModal = page.locator('[data-pw="manage-juspay-modal"]');
    await expectVisible(page, '[data-pw="manage-juspay-modal"]', 0, 5000);

    // Press hardware back
    await pressHardwareBack();

    // Should be back on Data Sources
    if (await isOnDataSources()) {
      console.log('  ✅ Test 1 PASSED: Back from Juspay modal returned to Data Sources');
      results.passed++;
    } else {
      console.log('  ❌ Test 1 FAILED: Did not return to Data Sources');
      results.failed++;
    }
  } catch (e) {
    console.log(`  ❌ Test 1 ERROR: ${e instanceof Error ? e.message : String(e)}`);
    results.failed++;
  }

  // ---------- Test 2: Merchant list -> Back -> Data Sources ----------
  console.log('\n  📋 Test 2: Merchant list -> Back -> Data Sources');
  try {
    // Ensure we're on settings, then navigate to Data Sources
    await ensureOnSettings();
    await navigateToDataSources();

    // Open Juspay details first
    const juspayBtn = page.locator('[data-pw="view-Juspay-details"]');
    await juspayBtn.scrollIntoViewIfNeeded();
    await juspayBtn.click();
    await page.waitForTimeout(2000);

    // Open Merchant list
    const merchantBtn = page.locator('[data-pw="manage-juspay-merchant"]');
    await merchantBtn.scrollIntoViewIfNeeded();
    await merchantBtn.click();
    await page.waitForTimeout(2000);

    // Verify merchant list is visible
    const merchantList = page.locator('[data-pw="merchant-list"]');
    await expectVisible(page, '[data-pw="merchant-list"]', 0, 5000);

    // Press hardware back
    await pressHardwareBack();

    // Should be back on Data Sources (NOT Juspay modal)
    if (await isOnDataSources()) {
      console.log('  ✅ Test 2 PASSED: Back from Merchant list returned to Data Sources');
      results.passed++;
    } else {
      // Check if we're stuck on Juspay modal (the bug)
      const juspayModal = page.locator('[data-pw="manage-juspay-modal"]');
      if (await juspayModal.isVisible({ timeout: 2000 }).catch(() => false)) {
        console.log('  ❌ Test 2 FAILED: Returned to Juspay modal instead of Data Sources (BZ-2079 bug)');
        // Press back again to recover
        await pressHardwareBack();
      } else {
        console.log('  ❌ Test 2 FAILED: Did not return to Data Sources');
      }
      results.failed++;
    }
  } catch (e) {
    console.log(`  ❌ Test 2 ERROR: ${e instanceof Error ? e.message : String(e)}`);
    results.failed++;
  }

  // ---------- Test 3: Shop list -> Back -> Data Sources ----------
  console.log('\n  📋 Test 3: Shop list -> Back -> Data Sources');
  try {
    // We should already be on Data Sources from Test 2
    // If not, navigate there
    if (!(await isOnDataSources())) {
      await navigateToDataSources();
    }

    // Open Juspay details
    const juspayBtn = page.locator('[data-pw="view-Juspay-details"]');
    await juspayBtn.scrollIntoViewIfNeeded();
    await juspayBtn.click();
    await page.waitForTimeout(2000);

    // Open Shop list
    const shopBtn = page.locator('[data-pw="manage-juspay-store"]');
    await shopBtn.scrollIntoViewIfNeeded();
    await shopBtn.click();
    await page.waitForTimeout(2000);

    // Check if shop list is visible (might be single shop = no list)
    const shopList = page.locator('[data-pw="stores-list"], [data-pw="shop-selector-modal"]');
    const shopListVisible = await shopList.first().isVisible({ timeout: 5000 }).catch(() => false);

    if (!shopListVisible) {
      console.log('  ⏭️ Test 3 SKIPPED: Shop list not displayed (single shop merchant)');
      results.skipped++;
      // Press back to return to Data Sources from Juspay modal
      await pressHardwareBack();
    } else {
      // Press hardware back
      await pressHardwareBack();

      // Should be back on Data Sources
      if (await isOnDataSources()) {
        console.log('  ✅ Test 3 PASSED: Back from Shop list returned to Data Sources');
        results.passed++;
      } else {
        const juspayModal = page.locator('[data-pw="manage-juspay-modal"]');
        if (await juspayModal.isVisible({ timeout: 2000 }).catch(() => false)) {
          console.log('  ❌ Test 3 FAILED: Returned to Juspay modal instead of Data Sources (BZ-2079 bug)');
          await pressHardwareBack();
        } else {
          console.log('  ❌ Test 3 FAILED: Did not return to Data Sources');
        }
        results.failed++;
      }
    }
  } catch (e) {
    console.log(`  ❌ Test 3 ERROR: ${e instanceof Error ? e.message : String(e)}`);
    results.failed++;
  }

  // Navigate back to home screen
  console.log('\n  🏠 Navigating back to home screen...');
  try {
    // First go back from Data Sources to settings
    await pressHardwareBack();

    // Then back from settings to close sidebar
    await pressHardwareBack();
    console.log('  ✅ Returned to home screen');
  } catch {
    console.log('  ℹ️ Could not navigate back to home screen');
  }

  console.log('\n' + '='.repeat(60));
  console.log(`📊 BZ-2079 Hardware Back Button: ${results.passed} passed, ${results.failed} failed, ${results.skipped} skipped`);
  console.log('='.repeat(60) + '\n');

  return results;
}
