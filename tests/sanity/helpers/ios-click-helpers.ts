/**
 * ios-click-helpers.ts
 *
 * Platform-safe click and navigation utilities.
 *
 * Design principle — no polling loops
 * ------------------------------------
 * Instead of manual setTimeout retry loops, we use the built-in wait
 * mechanisms that are already on the proxy / Playwright Page:
 *
 *   iOS  (proxy) : page.waitForSelector(sel)  → driver.$(sel).waitForDisplayed()
 *                  page.locator(sel).click()  → driver.$(sel).click()  (real XCUITest tap)
 *   Android      : page.locator(sel).waitFor({ state:'visible' })
 *                  page.locator(sel).click()  (Playwright)
 *
 * WebdriverIO's waitForDisplayed delegates to the Appium / XCUITest protocol,
 * which has its own efficient polling backed by the native accessibility tree —
 * far cheaper than JS setTimeout loops running inside the test process.
 *
 * For the confirmation-dialog click we cannot use a CSS selector because the
 * button has no stable testid, only a text label.  We use driver.$$('button')
 * (raw WebdriverIO element array) and call .click() on the matched element —
 * a real XCUITest tap that fires React synthetic events, unlike DOM .click()
 * inside evaluate().
 */

import { Page } from '@playwright/test';
import { isIOS } from '../../config/platform.config.js';

// ── helpers ──────────────────────────────────────────────────────────────────

/**
 * Wait for a CSS selector to be visible then click it.
 * Uses the proxy's waitForSelector (→ WdIO waitForDisplayed) on iOS,
 * and Playwright's built-in waitFor on Android.
 */
async function waitAndClick(page: any, selector: string, timeout = 15000): Promise<void> {
  if (isIOS) {
    await page.waitForSelector(selector, { timeout });
    await page.locator(selector).click();
  } else {
    await (page as Page).locator(selector).waitFor({ state: 'visible', timeout });
    await (page as Page).locator(selector).click();
  }
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Open sidebar and navigate to the settings panel.
 *
 * Uses waitForSelector / waitFor before every click so there are no fixed
 * sleeps and no manual retry loops — the Appium/Playwright wait handles it.
 */
export async function openSidebarAndSettings(page: any): Promise<void> {
  console.log('\n📂 Opening sidebar for merchant/shop navigation...');

  await waitAndClick(page, '[data-pw="v2-merchant-initial"]', 15000);
  await waitAndClick(page, '[testid="sidebar-v2-footer"]', 10000);
  // Confirm settings panel is open by waiting for the logout row
  if (isIOS) {
    await page.waitForSelector('[testid="logout"]', { timeout: 10000 });
  } else {
    await (page as Page).locator('[testid="logout"]').waitFor({ state: 'visible', timeout: 10000 });
  }
  console.log('✅ Settings opened');
}

/**
 * Dismiss the logout confirmation dialog.
 *
 * The confirm button has testId="confirm-logout-button" (from LogoutConfirmationModal.svelte).
 * We click it by stable testId — no text matching needed.
 *
 * Returns true if the dialog appeared and was dismissed, false if it never appeared.
 * Never throws — some flows may not show a confirmation dialog.
 */
export async function dismissConfirmDialog(page: any, timeout = 8000): Promise<boolean> {
  // The confirm button has data-pw on both a wrapper div AND the inner <button>.
  // Target the button element directly to ensure a real click fires.
  const selector = 'button[data-pw="confirm-logout-button"]';
  try {
    if (isIOS) {
      await page.waitForSelector(selector, { timeout });
      await page.locator(selector).first().click();
    } else {
      await (page as Page).locator(selector).first().waitFor({ state: 'visible', timeout });
      await (page as Page).locator(selector).first().click();
    }
    console.log('✅ Logout confirmation dialog dismissed');
    return true;
  } catch {
    console.log('ℹ️  No logout confirmation dialog detected');
    return false;
  }
}

/**
 * Full logout sequence:
 *   1. Open sidebar → settings
 *   2. Click [testid="logout"]
 *   3. Dismiss confirmation dialog (if any)
 *   4. Wait for the post-logout screen to load
 *   5. On iOS: re-acquire the WebView context (WKWebView reloads after logout)
 *
 * Returns the updated page reference (important on iOS where the proxy
 * must be re-pointed at the fresh WebView context).
 */
export async function performLogout(page: any, deviceManager?: any): Promise<any> {
  await openSidebarAndSettings(page);

  await waitAndClick(page, '[testid="logout"]', 10000);
  console.log('🔄 Logout clicked — waiting for confirmation...');

  // Confirmation dialog: give it 1.5 s to animate in, then dismiss
  await new Promise(r => setTimeout(r, 1500));
  await dismissConfirmDialog(page, 8000);

  // On iOS the WKWebView fully reloads the React bundle after logout.
  // Re-acquiring the context gives us a proxy backed by the fresh DOM.
  if (isIOS && deviceManager) {
    page = await deviceManager.getPage();
    console.log('✅ WebView context re-acquired after logout');
  } else {
    // Android: small settle wait for the navigation animation
    await new Promise(r => setTimeout(r, 1000));
  }

  return page;
}
