/**
 * Demo Mode Helpers
 * Handles navigation and validation for LOGGED OUT state only
 * 
 * NOTE: Demo mode toggle has been moved to acme-store-validation-helpers.ts
 * - Before login / After logout = Demo mode UI (this file validates)
 * - Demo mode toggle (logged in) = Acme store UI (see acme-store-validation-helpers.ts)
 */

import { Page, expect } from '@playwright/test';
import { validateDemoModeUI } from './demo-mode-ui-elements';
import { expectVisible } from './ios-safe-expect.js';

/**
 * Navigate back to home screen from any state
 * @param page - WebView Page
 */
export async function navigateToHomeScreen(
  page: Page
): Promise<void> {
  console.log('\n🏠 Navigating to home screen...');

  // Close sidebar if open
  const sidebarClose = page.locator('[data-pw="sidebar-v2-toggle"]');
  const isSidebarOpen = await sidebarClose.isVisible();
  if (isSidebarOpen) {
    await sidebarClose.click();
    await page.waitForTimeout(1000);
  }

  // Close any modal or back navigation
  // const backButton = page.locator('[data-pw="back-button"], [testid="back-button"]').first();
  // const isBackVisible = await backButton.isVisible();
  // if (isBackVisible) {
  //   await backButton.click();
  //   await page.waitForTimeout(1000);
  // }

  // Verify home screen loaded
  await expectVisible(page, '[data-pw="v2-merchant-initial"]');
  console.log('✅ Home screen loaded');
}

/**
 * Validate demo mode UI - re-exported from demo-mode-ui-elements
 * This validates LOGGED OUT state (before login / after logout)
 * For logged in demo mode with toggle enabled, use Acme store validation
 */
export { validateDemoModeUI };

/**
 * Click "Get Started" button to navigate to login (only in logged out state)
 * @param page - WebView Page
 */
export async function clickGetStarted(page: Page): Promise<void> {
  console.log('\n🔼 Clicking Get Started button...');
  console.log('   Note: This button is only available when logged out');

  // getByText not available on iOS proxy — use evaluate for iOS, Playwright API for Android
  const getStartedBtn = page.getByText('Get started', { exact: false }).first();
  if (typeof (page as any).evaluate === 'function' && typeof getStartedBtn.waitFor !== 'function') {
    // iOS proxy path
    await (page as any).evaluate((txt: string) => {
      const el = Array.from(document.querySelectorAll('*')).find(
        e => ((e as HTMLElement).innerText || e.textContent || '').includes(txt)
      ) as HTMLElement | undefined;
      el?.click();
    }, 'Get started');
  } else {
    await getStartedBtn.waitFor({ state: 'visible' });
    await getStartedBtn.click();
  }
  console.log('✅ Get Started button clicked');
  await page.waitForTimeout(2000);
}
