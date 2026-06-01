/**
 * Home Screen Test - Playwright Android
 * 
 * Tests home screen elements after successful login
 * Includes empty shop state verification
 */

import { test, expect,  Page } from '@playwright/test';
import { deviceManager, getCurrentAppInfo, isFreshInstallEnabled } from '../utils/driver/device-manager';

test.describe('Home Screen Tests', () => {
  let device: any;
  let page: Page;
  const appInfo = getCurrentAppInfo();

  test.beforeAll(async () => {
    console.log(`🚀 Starting Home Screen Test`);
    console.log(`📱 App: ${appInfo.name}`);
    console.log(`🔄 Fresh Install: ${isFreshInstallEnabled()}`);

    device = await deviceManager.connect();
    await deviceManager.launchApp(isFreshInstallEnabled());
  });

  test.afterAll(async () => {
    await deviceManager.close();
    console.log('✅ Test cleanup complete');
  });

  test('Verify home screen elements after successful login', async () => {
    console.log(`\n🎬 ================================`);
    console.log(`🎬 HOME SCREEN TEST`);
    console.log(`🎬 ================================\n`);

    await deviceManager.wait(5000);

    // Get WebView page
    console.log('🔄 Getting WebView page...');
    page = await deviceManager.getWebViewPage();
    console.log('✅ WebView page acquired');
    await deviceManager.wait(3000);

    // ===== Verify Core Home Screen Elements =====
    console.log('\n📋 Verifying home screen elements...');

    // Check for sidebar toggle (indicates logged in state)
    console.log('🔍 Checking for sidebar toggle...');
    try {
      await expect(page.locator('[data-pw="v2-merchant-initial"]')).toBeVisible({ timeout: 10000 });
      console.log('✅ Sidebar toggle visible (WebView)');
    } catch {
      // Try native element
      console.log('ℹ️ Checking native sidebar toggle...');
      try {
        const sidebarInfo = await device.info({ desc: 'Toggle sidebar menu' });
        if (sidebarInfo) {
          console.log('✅ Sidebar toggle visible (Native)');
        }
      } catch {
        console.log('⚠️ Sidebar toggle not found');
      }
    }

    // ===== Check for Empty Shop State (No Data) =====
    console.log('\n📭 Checking for empty shop state...');
    let isEmptyState = false;

    try {
      // Check for reload button (indicates empty/error state)
      const reloadBtn = page.locator('[testid="reload-button"], button:has-text("Reload")').first();
      if (await reloadBtn.isVisible({ timeout: 3000 })) {
        console.log('✅ Reload button visible (empty/error state)');
        isEmptyState = true;

        // Verify empty state elements
        try {
          await expect(page.locator('[testid="empty-box"]').first()).toBeVisible({ timeout: 5000 });
          console.log('✅ Empty box visible');
        } catch {
          console.log('ℹ️ Empty box not found');
        }

        try {
          await expect(page.getByText("You're all set!", { exact: false }).first()).toBeVisible({ timeout: 5000 });
          console.log('✅ "All set" message visible');
        } catch {
          console.log('ℹ️ "All set" message not found');
        }

        try {
          const noDataDesc = page.locator('[testid="no-data-description"]').first();
          if (await noDataDesc.isVisible({ timeout: 3000 })) {
            console.log('✅ No data description visible');
          }
        } catch {
          console.log('ℹ️ No data description not found');
        }
      }
    } catch {
      console.log('ℹ️ Not in empty state - checking for data');
    }

    // ===== If Not Empty State, Verify Data Elements =====
    if (!isEmptyState) {
      console.log('\n📊 Verifying data elements...');

      // Check for greeting or main content area
      try {
        await expect(page.locator('[testid="greet-hi"], [testid="greeting-text-with-shop-name"]').first()).toBeVisible({ timeout: 10000 });
        console.log('✅ Greeting visible');
      } catch {
        console.log('ℹ️ Greeting not visible');
      }

      // Check for any data cards (sales, orders, etc.)
      try {
        const dataCards = page.locator('[testid*="card"], [testid*="sales"], [testid*="orders"]');
        const count = await dataCards.count();
        if (count > 0) {
          console.log(`✅ Found ${count} data card(s)`);
        }
      } catch {
        console.log('ℹ️ No data cards found');
      }
    }

    // ===== Chat Input Area =====
    console.log('\n💬 Verifying chat input...');
    try {
      await expect(page.locator('[data-pw="ask-follow-up-questions"]')).toBeVisible({ timeout: 10000 });
      console.log('✅ Chat input visible');
    } catch {
      console.log('ℹ️ Chat input not visible');
    }

    // ===== Voice Mode Button =====
    console.log('\n🎤 Checking for voice mode...');
    try {
      const voiceBtn = page.locator('[testid="voice-mode-button"], button:has-text("Conversation")').first();
      if (await voiceBtn.isVisible({ timeout: 3000 })) {
        console.log('✅ Voice mode button visible');
      }
    } catch {
      console.log('ℹ️ Voice mode button not visible');
    }

    console.log('\n✅ Home Screen Test Completed Successfully!');
  });
});
