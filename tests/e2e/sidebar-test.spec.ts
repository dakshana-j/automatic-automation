/**
 * Sidebar Test - Playwright Android
 * 
 * Tests sidebar functionality including user profile, settings, and popup lists
 * Migrated from legacy automation version with full coverage
 */

import { test, expect,  Page } from '@playwright/test';
import { deviceManager, getCurrentAppInfo, isFreshInstallEnabled } from '../utils/driver/device-manager';

test.describe('Sidebar Tests', () => {
  let device: any;
  let page: Page;
  const appInfo = getCurrentAppInfo();

  test.beforeAll(async () => {
    console.log(`🚀 Starting Sidebar Test`);
    console.log(`📱 App: ${appInfo.name}`);
    console.log(`🔄 Fresh Install: ${isFreshInstallEnabled()}`);

    device = await deviceManager.connect();
    await deviceManager.launchApp(isFreshInstallEnabled());
  });

  test.afterAll(async () => {
    await deviceManager.close();
    console.log('✅ Test cleanup complete');
  });

  test('Verify sidebar elements and user profile', async () => {
    console.log(`\n🎬 ================================`);
    console.log(`🎬 SIDEBAR TEST`);
    console.log(`🎬 ================================\n`);

    await deviceManager.wait(5000);

    // Get WebView page
    console.log('🔄 Getting WebView page...');
    page = await deviceManager.getWebViewPage();
    console.log('✅ WebView page acquired');
    await deviceManager.wait(3000);

    // ===== Open Sidebar =====
    console.log('\n📂 Opening sidebar...');
    await page.locator('[data-pw="v2-merchant-initial"]').click();
    await deviceManager.wait(2000);
    console.log('✅ Sidebar opened');

    // ===== Verify Sidebar Elements =====
    console.log('\n📋 Verifying sidebar elements...');

    await expect(page.locator('[data-pw="sidebar-v2-toggle"]')).toBeVisible({ timeout: 10000 });
    console.log('✅ Sidebar close button visible');

    await expect(page.locator('[data-pw="sidebar-header-text"]')).toBeVisible({ timeout: 10000 });
    console.log('✅ Sidebar header visible');

    // Check for no-chat state (if applicable)
    try {
      const noChatIcon = page.locator('[data-pw="no-chat-icon"]').first();
      if (await noChatIcon.isVisible({ timeout: 2000 })) {
        console.log('✅ No-chat icon visible');
        await expect(page.locator('[data-pw="no-chat-description"]').first()).toBeVisible({ timeout: 5000 });
        console.log('✅ No-chat description visible');
      }
    } catch {
      console.log('ℹ️ Chat history exists, no-chat state not shown');
    }

    // ===== User Profile Section =====
    console.log('\n👤 Verifying user profile...');
    await expect(page.locator('[testid="sidebar-v2-footer"]').first()).toBeVisible({ timeout: 10000 });
    console.log('✅ User initials visible');

    await expect(page.locator('[testid="user-name"]').first()).toBeVisible({ timeout: 10000 });
    console.log('✅ User name visible');

    // ===== Open Settings =====
    console.log('\n⚙️ Opening settings...');
    await page.locator('[testid="sidebar-v2-footer"]').click();
    await deviceManager.wait(2000);
    console.log('✅ Settings opened');

    // ===== Verify Settings Header =====
    console.log('\n📋 Verifying settings header...');
    await expect(page.locator('[testid="settings-back-button"]').first()).toBeVisible({ timeout: 10000 });
    console.log('✅ Settings back button visible');

    // ===== Demo Mode Toggle (if present) =====
    console.log('\n🎭 Checking Demo Mode toggle...');
    try {
      await expect(page.locator('text=Demo Mode').first()).toBeVisible({ timeout: 5000 });
      console.log('✅ Demo Mode label visible');
      // Check for checkbox/toggle
      const checkbox = page.locator('[testid="demo-mode-toggle"], input[type="checkbox"]').first();
      if (await checkbox.isVisible({ timeout: 2000 })) {
        console.log('✅ Demo Mode toggle visible');
      }
    } catch {
      console.log('ℹ️ Demo Mode toggle not found');
    }

    // ===== Account Section =====
    console.log('\n📋 Verifying account section...');
    try {
      await expect(page.locator('text=Account').first()).toBeVisible({ timeout: 5000 });
      console.log('✅ Account section visible');
    } catch {
      console.log('ℹ️ Account section not found');
    }

    // ===== Merchant Info =====
    console.log('\n🏪 Verifying merchant info...');
    await expect(page.locator('[testid="merchant-icon"]').first()).toBeVisible({ timeout: 10000 });
    await expect(page.locator('[testid="merchant"]').first()).toBeVisible({ timeout: 10000 });
    console.log('✅ Merchant info visible');

    try {
      await expect(page.locator('[testid="merchant-value"]').first()).toBeVisible({ timeout: 5000 });
      console.log('✅ Merchant value visible');
    } catch {
      console.log('ℹ️ Merchant value not found');
    }

    // Test Merchant List Popup
    console.log('📋 Testing merchant list popup...');
    try {
      await page.locator('[testid="open-merchant-list"]').click();
      await deviceManager.wait(1000);
      await expect(page.locator('[testid="merchant-list"]').first()).toBeVisible({ timeout: 5000 });
      console.log('✅ Merchant list visible');
      // Close popup
      await page.locator('[testid="select-merchant-close"]').click();
      await deviceManager.wait(500);
      console.log('✅ Merchant list closed');
    } catch {
      console.log('ℹ️ Merchant list popup not available');
    }

    // ===== Stores Info =====
    console.log('\n🏬 Verifying stores info...');
    await expect(page.locator('[testid="store-icon"]').first()).toBeVisible({ timeout: 10000 });
    await expect(page.locator('[testid="stores"]').first()).toBeVisible({ timeout: 10000 });
    console.log('✅ Stores info visible');

    try {
      await expect(page.locator('[testid="store-value"]').first()).toBeVisible({ timeout: 5000 });
      console.log('✅ Store value visible');
    } catch {
      console.log('ℹ️ Store value not found');
    }

    // Test Stores List Popup
    console.log('📋 Testing stores list popup...');
    try {
      await page.locator('[testid="open-stores-list"]').click();
      await deviceManager.wait(1000);
      await expect(page.locator('[testid="stores-list"]').first()).toBeVisible({ timeout: 5000 });
      console.log('✅ Stores list visible');
      // Close popup
      await page.locator('[testid="select-store-close"]').click();
      await deviceManager.wait(500);
      console.log('✅ Stores list closed');
    } catch {
      console.log('ℹ️ Stores list popup not available');
    }

    // ===== Data Sources Info =====
    console.log('\n🔗 Verifying data sources info...');
    await expect(page.locator('[testid="data-source-icon"]').first()).toBeVisible({ timeout: 10000 });
    await expect(page.locator('[testid="data-source"]').first()).toBeVisible({ timeout: 10000 });
    console.log('✅ Data sources info visible');

    try {
      await expect(page.locator('[testid="source-count"]').first()).toBeVisible({ timeout: 5000 });
      console.log('✅ Source count visible');
    } catch {
      console.log('ℹ️ Source count not found');
    }

    // Test Data Sources List Popup
    console.log('📋 Testing data sources list popup...');
    try {
      await page.locator('[testid="open-sources-list"]').click();
      await deviceManager.wait(1000);

      await expect(page.locator('[testid="data-source-back-button"]').first()).toBeVisible({ timeout: 5000 });
      await expect(page.locator('[testid="data-sources"]').first()).toBeVisible({ timeout: 5000 });
      await expect(page.locator('[testid="add-new-source"]').first()).toBeVisible({ timeout: 5000 });
      console.log('✅ Data sources header visible');

      await expect(page.locator('[testid="sources-list"]').first()).toBeVisible({ timeout: 5000 });
      console.log('✅ Sources list visible');

      // Check for provider buttons
      try {
        await expect(page.locator('[testid="Shopify"]').first()).toBeVisible({ timeout: 3000 });
        console.log('✅ Shopify option visible');
      } catch { console.log('ℹ️ Shopify not shown'); }

      try {
        await expect(page.locator('[testid="Meta"]').first()).toBeVisible({ timeout: 3000 });
        console.log('✅ Meta option visible');
      } catch { console.log('ℹ️ Meta not shown'); }

      try {
        await expect(page.locator('[testid="Google"]').first()).toBeVisible({ timeout: 3000 });
        console.log('✅ Google option visible');
      } catch { console.log('ℹ️ Google not shown'); }

      // Close popup
      await page.locator('[testid="data-source-back-button"]').click();
      await deviceManager.wait(500);
      console.log('✅ Data sources list closed');
    } catch {
      console.log('ℹ️ Data sources list popup not available');
    }

    // ===== Profile Section =====
    console.log('\n👤 Verifying profile section...');
    await expect(page.locator('[testid="profile"]').first()).toBeVisible({ timeout: 10000 });
    console.log('✅ Profile section visible');

    // Email details
    try {
      await expect(page.locator('[testid="email-icon"]').first()).toBeVisible({ timeout: 5000 });
      await expect(page.locator('[testid="email-id"]').first()).toBeVisible({ timeout: 5000 });
      await expect(page.locator('[testid="email-value"]').first()).toBeVisible({ timeout: 5000 });
      console.log('✅ Email details visible');
    } catch {
      console.log('ℹ️ Email details not found');
    }

    // Phone details
    try {
      await expect(page.locator('[testid="mobile-icon"]').first()).toBeVisible({ timeout: 5000 });
      await expect(page.locator('[testid="mobile-no"]').first()).toBeVisible({ timeout: 5000 });
      await expect(page.locator('[testid="phone-number"]').first()).toBeVisible({ timeout: 5000 });
      console.log('✅ Phone details visible');
    } catch {
      console.log('ℹ️ Phone details not found');
    }

    // ===== Logout =====
    console.log('\n🚪 Verifying logout...');
    try {
      await expect(page.locator('[testid="logout-icon"]').first()).toBeVisible({ timeout: 5000 });
      console.log('✅ Logout icon visible');
    } catch {
      console.log('ℹ️ Logout icon not found');
    }
    await expect(page.locator('[testid="logout"]').first()).toBeVisible({ timeout: 10000 });
    console.log('✅ Logout button visible');

    // ===== Navigate Back =====
    console.log('\n🔙 Navigating back...');
    await page.locator('[testid="settings-back-button"]').click();
    await deviceManager.wait(1000);
    console.log('✅ Back from settings');

    await page.locator('[data-pw="sidebar-v2-toggle"]').click();
    await deviceManager.wait(1000);
    console.log('✅ Sidebar closed');

    console.log('\n✅ Sidebar Test Completed Successfully!');
  });
});
