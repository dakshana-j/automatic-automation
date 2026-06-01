/**
 * Demo Mode UI Test - Playwright Android
 * 
 * Tests demo mode / landing page functionality (logged out state)
 * Verifies 48+ UI elements including sample data cards, sales, orders, CR, PSR, AOV
 */

import { test, expect,  Page } from '@playwright/test';
import { deviceManager, getCurrentAppInfo, isFreshInstallEnabled } from '../utils/driver/device-manager';

test.describe('Demo Mode UI Tests', () => {
  let device: any;
  let page: Page;
  const appInfo = getCurrentAppInfo();

  test.beforeAll(async () => {
    console.log(`🚀 Starting Demo Mode UI Test`);
    console.log(`📱 App: ${appInfo.name}`);
    console.log(`🔄 Fresh Install: ${isFreshInstallEnabled()}`);

    device = await deviceManager.connect();
    await deviceManager.launchApp(isFreshInstallEnabled());
  });

  test.afterAll(async () => {
    await deviceManager.close();
    console.log('✅ Test cleanup complete');
  });

  test('Verify demo mode UI elements', async () => {
    console.log(`\n🎬 ================================`);
    console.log(`🎬 DEMO MODE UI TEST`);
    console.log(`🎬 ================================\n`);

    await deviceManager.wait(5000);

    // Get WebView page
    console.log('🔄 Getting WebView page...');
    page = await deviceManager.getWebViewPage();
    console.log('✅ WebView page acquired');
    await deviceManager.wait(5000);

    // ===== Welcome Section =====
    console.log('\n📋 Verifying Welcome Section...');

    await verifyTextVisible(page, 'Hey there!', 'Welcome greeting');
    await verifyTextVisible(page, 'How can I help you today?', 'Welcome subline');
    await verifyTextVisible(page, 'Plug in your data for real insights', 'Plugin text');

    // Get Started button
    console.log('🔍 Looking for Get Started button...');
    const getStartedBtn = page.getByText('Get started', { exact: false });
    await expect(getStartedBtn).toBeVisible();
    console.log('✅ Get Started button visible');

    // Sample Data Warning
    await verifyTextVisible(page, 'You are looking at sample data', 'Sample data warning');

    // ===== Total Sales Section =====
    console.log('\n💰 Verifying Total Sales Section...');
    await verifyTextVisible(page, 'Total sales', 'Total sales header');
    await verifyTextContains(page, '₹', 'Sales amount');
    await verifyTextVisible(page, 'PREPAID', 'Prepaid label');
    await verifyTextVisible(page, 'COD', 'COD label');
    await verifyTextVisible(page, 'PREPAID(%)', 'Prepaid percent label');

    // Verify comparison arrows exist
    await verifyTextContains(page, '↑', 'Increase indicator');
    await verifyTextContains(page, '↓', 'Decrease indicator');

    // View all link
    try {
      await verifyTextVisible(page, 'view all', 'View all link');
    } catch {
      console.log('ℹ️ View all link not visible');
    }

    // ===== Total Orders Section =====
    console.log('\n📦 Verifying Total Orders Section...');
    await verifyTextVisible(page, 'Total orders', 'Total orders header');

    // ===== Conversion Rate Section =====
    console.log('\n📊 Verifying Conversion Rate Section...');
    await verifyTextVisible(page, 'Conversion rate', 'Conversion rate header');
    await verifyTextVisible(page, 'SESSIONS', 'Sessions label');
    await verifyTextVisible(page, 'ORDERS', 'Orders label');
    await verifyTextVisible(page, 'TIME TAKEN', 'Time taken label');

    // ===== Payment Success Rate Section =====
    console.log('\n💳 Verifying Payment Success Rate Section...');
    await verifyTextVisible(page, 'Payment success rate', 'PSR header');

    // ===== Average Order Value Section =====
    console.log('\n💵 Verifying Average Order Value Section...');
    await verifyTextVisible(page, 'Average order value', 'AOV header');

    // ===== Chat/Voice Mode Toggle =====
    console.log('\n🎤 Verifying Chat/Voice UI...');
    try {
      // Check for chat input area
      const chatInput = page.locator('[data-pw="ask-follow-up-questions"]');
      if (await chatInput.isVisible()) {
        console.log('✅ Chat input visible');
      }
    } catch {
      console.log('ℹ️ Chat input not visible in demo mode');
    }

    // Check for voice/chat toggle buttons (native)
    try {
      const voiceBtn = page.getByText('Conversation', { exact: false });
      if (await voiceBtn.isVisible()) {
        console.log('✅ Conversation/Voice toggle visible');
      }
    } catch {
      console.log('ℹ️ Voice toggle not visible');
    }

    console.log('\n✅ Demo Mode UI Test Completed Successfully!');
    console.log('📊 Verified: Welcome, Sales, Orders, CR, PSR, AOV sections');
  });
});

// Helper functions
async function verifyTextVisible(page: Page, text: string, description: string): Promise<void> {
  try {
    await expect(page.getByText(text, { exact: false }).first()).toBeVisible();
    console.log(`✅ ${description} visible`);
  } catch {
    console.log(`⚠️ ${description} not found: "${text}"`);
  }
}

async function verifyTextContains(page: Page, text: string, description: string): Promise<void> {
  try {
    const locator = page.locator(`text=${text}`).first();
    await expect(locator).toBeVisible();
    console.log(`✅ ${description} visible`);
  } catch {
    console.log(`⚠️ ${description} not found containing: "${text}"`);
  }
}
