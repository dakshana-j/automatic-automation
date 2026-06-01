/**
 * Data Sources Utilities
 * Handles setup, deletion, and verification of data sources (Google, Shopify, Meta)
 *
 * Adapted from Android Playwright version to iOS WebDriverIO.
 * Key changes:
 * - Page, AndroidDevice removed -> Browser only
 * - device.tap({text: '...'}) -> deviceManager.switchToNative() + Appium accessibility selectors
 * - page.locator(sel).click() -> clickElement(driver, sel) or driver.$(sel).click()
 * - page.locator(sel).fill() -> fillInput(driver, sel, value)
 * - page.locator(sel).waitFor() -> driver.$(sel).waitForDisplayed()
 * - page.locator(sel).innerText() -> driver.$(sel).getText()
 * - expect(locator).toBeVisible() -> driver.$(sel).waitForDisplayed()
 * - expect(locator).toBeHidden() -> waitForHidden helper
 * - verifyElement(page, sel, desc) -> local assertVisible helper
 * - device.shell('input text "..."') -> driver.setValue() or sendKeys in native context
 */

import { Browser } from 'webdriverio';
import { wait, clickElement, fillInput, isVisible } from './element-helpers';
import { deviceManager } from './driver/device-manager';
import { TOTP } from 'otpauth';
import AppLocators from '../locators/app.locators';

// Suppress TS errors for document in driver.execute() callbacks
declare const document: any;

/**
 * Generate TOTP (for Shopify)
 */
export function generateTOTP(secret: string): string {
  const totp = new TOTP({
    issuer: 'Shopify',
    label: 'DataSource',
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: secret,
  });
  return totp.generate();
}

/**
 * Assert element is visible with optional timeout
 */
async function assertVisible(
  driver: Browser,
  selector: string,
  description: string,
  timeout: number = 10000
): Promise<void> {
  console.log(`   Verifying ${description}...`);
  const element = await driver.$(selector);
  await element.waitForDisplayed({ timeout });
  console.log(`   ${description} is visible`);
}

/**
 * Tap a native iOS element by accessibility label or predicate
 * Switches to native context, taps, then switches back to WebView
 * @param driver - WebDriverIO Browser
 * @param text - Text to look for on native button/element
 * @param timeout - Timeout for finding the element
 */
async function tapNativeText(
  driver: Browser,
  text: string,
  timeout: number = 10000
): Promise<void> {
  await deviceManager.switchToNative();
  await wait(500);

  const selectors = [
    `~${text}`, // accessibility id
    `-ios predicate string:label == "${text}"`, // exact label match
    `-ios predicate string:label CONTAINS "${text}"`, // partial label match
    `-ios predicate string:name == "${text}"`, // name match
    `-ios class chain:**/XCUIElementTypeButton[\`label == "${text}"\`]`, // button with label
    `-ios class chain:**/XCUIElementTypeStaticText[\`label == "${text}"\`]`, // static text
  ];

  let tapped = false;
  const startTime = Date.now();
  for (const selector of selectors) {
    if (tapped) break;
    if (Date.now() - startTime > timeout) break;
    try {
      const element = await driver.$(selector);
      const exists = await element.waitForExist({
        timeout: Math.max(timeout - (Date.now() - startTime), 1000),
      });
      if (exists) {
        await element.click();
        console.log(`   Tapped native element: "${text}"`);
        tapped = true;
      }
    } catch {
      // Try next selector
    }
  }

  if (!tapped) {
    // Switch back before throwing
    try {
      await deviceManager.switchToWebView();
    } catch {}
    throw new Error(`Native element not found: "${text}"`);
  }

  // Switch back to WebView
  try {
    await deviceManager.switchToWebView();
  } catch {
    // May need a moment for WebView to be ready
    await wait(1000);
    await deviceManager.switchToWebView();
  }
}

/**
 * Try to tap a native iOS element (non-throwing)
 * @returns true if tapped, false otherwise
 */
async function tryTapNativeText(
  driver: Browser,
  text: string,
  timeout: number = 3000
): Promise<boolean> {
  try {
    await deviceManager.switchToNative();
    await wait(300);

    const selectors = [
      `~${text}`,
      `-ios predicate string:label == "${text}"`,
      `-ios predicate string:label CONTAINS "${text}"`,
    ];

    const startTime = Date.now();
    for (const selector of selectors) {
      if (Date.now() - startTime > timeout) break;
      try {
        const element = await driver.$(selector);
        const exists = await element.waitForExist({
          timeout: Math.max(timeout - (Date.now() - startTime), 500),
        });
        if (exists) {
          await element.click();
          console.log(`   Tapped native: "${text}"`);
          try {
            await deviceManager.switchToWebView();
          } catch {
            // WebView switch may fail temporarily
          }
          return true;
        }
      } catch {
        // Try next selector
      }
    }

    try {
      await deviceManager.switchToWebView();
    } catch {
      // WebView switch may fail temporarily
    }
    return false;
  } catch {
    try {
      await deviceManager.switchToWebView();
    } catch {
      // WebView switch may fail temporarily
    }
    return false;
  }
}

/**
 * Navigate to Data Sources (if not already there)
 */
export async function navigateBackToDataSources(driver: Browser) {
  console.log('\nNavigating back to Data Sources page...');
  try {
    await clickElement(driver, AppLocators.dataSources.dataSourceBackButton);
    await wait(1000);
    await clickElement(driver, AppLocators.settings.backButtonTestId);
    await wait(1000);
    await clickElement(driver, AppLocators.sidebar.closeSidebar);
    await wait(1000);
  } catch {
    // Fallback to reopening settings
    console.log('Standard back navigation failed, trying sidebar reset...');
    try {
      await clickElement(driver, AppLocators.home.merchantInitial);
      await wait(1000);
      await clickElement(driver, AppLocators.sidebar.openSettings);
      await wait(1000);
      await clickElement(driver, AppLocators.dataSources.openSourcesList);
    } catch (e) {
      console.log('Failed to navigate back to sources');
      throw e;
    }
  }
  console.log('Back/Navigation logic executed');
}

/**
 * Delete all connected sources
 */
export async function deleteSources(driver: Browser) {
  console.log('\n===== Deleting Data Sources =====');

  // Check count
  let count = 0;
  try {
    const countEl = await driver.$('[testid="source-count"]');
    await countEl.waitForDisplayed({ timeout: 5000 });
    const text = await countEl.getText();
    const match = text.match(/(\d+)\s+Connected/i);
    if (match) {
      count = parseInt(match[1], 10);
    }
  } catch {
    console.log('No source count found');
    return;
  }

  if (count === 0) {
    console.log('No connected sources to delete');
    return;
  }

  console.log(`Found ${count} connected source(s) to delete`);

  // Wait to ensure list is open
  await clickElement(driver, '[testid="open-sources-list"]');

  for (let i = 0; i < count; i++) {
    await wait(1000);
    const sourceTypes = ['Google', 'Shopify', 'Meta'];
    let deleted = false;

    for (const type of sourceTypes) {
      if (deleted) break;
      const deleteSelector = `[testid="delete-source-icon-${type}"]`;
      if (await isVisible(driver, deleteSelector)) {
        console.log(`Deleting ${type}...`);
        await clickElement(driver, deleteSelector);
        await wait(2000);
        // Confirm delete
        await clickElement(driver, '[testid="remove-source"]');
        await wait(2000);
        console.log(`${type} deleted`);
        deleted = true;
      }
    }
  }
  console.log('All sources deleted');
}

/**
 * Validate UI and Prep
 */
export async function validateUI(driver: Browser) {
  console.log('\n===== Validating Data Sources UI =====');

  // Wait for WebView to fully stabilize
  await wait(5000);

  // Verify we're logged in (sidebar toggle visible)
  console.log('Verifying logged-in state...');
  try {
    const sidebarToggle = await driver.$('[data-pw="v2-merchant-initial"]');
    await sidebarToggle.waitForDisplayed({ timeout: 15000 });
    console.log('Logged in confirmed');
  } catch (e) {
    console.log('Not logged in - sidebar toggle not found');
    throw new Error('Must be logged in to run data sources test');
  }

  // Navigate to settings -> sources
  await clickElement(driver, '[data-pw="v2-merchant-initial"]');
  await wait(2000);
  await clickElement(driver, '[testid="sidebar-v2-footer"]');
  await wait(1000);

  await assertVisible(driver, '[testid="source-count"]', 'Source Count');

  // Cleanup first
  await deleteSources(driver);

  // Helper to verify add buttons exist
  await assertVisible(driver, '[testid="add-new-source"]', 'Add New Source header');
  await assertVisible(driver, '[testid="Shopify"]', 'Shopify Option');
}

/**
 * Setup Google Data Source
 * On iOS, Google OAuth opens a native Safari/ASWebAuthenticationSession view
 * We use native context switching to interact with account selection
 */
export async function setupGoogleDataSource(driver: Browser) {
  console.log('\n===== Setting Up Google Data Source =====');
  await clickElement(driver, '[data-pw="connect-Google"]');
  await wait(2000);

  // Switch to native context - the popup is a SYSTEM ALERT with Cancel/Continue buttons
  // (ASWebAuthenticationSession: '"App" Wants to Use "google.com" to Sign In')
  await deviceManager.switchToNative();
  console.log('Switched to native context for Google OAuth');

  // Click Continue on the native system alert
  // System alerts need special handling - try alert API first, then XCUIElementTypeButton
  console.log('Looking for Continue button on native popup...');
  let continueTapped = false;

  // Approach 1: Use Appium's alert accept (handles system alerts directly)
  try {
    await wait(2000); // Wait for alert to appear
    const alertText = await driver.getAlertText();
    console.log(`   Alert detected: "${alertText}"`);
    await driver.acceptAlert();
    console.log('   Continue tapped via alert accept');
    continueTapped = true;
  } catch {
    console.log('   No alert detected via getAlertText, trying button selectors...');
  }

  // Approach 2: Find the button in SpringBoard's view hierarchy
  if (!continueTapped) {
    const selectors = [
      `-ios class chain:**/XCUIElementTypeButton[\`label == "Continue"\`]`,
      `-ios predicate string:type == "XCUIElementTypeButton" AND label == "Continue"`,
      `~Continue`,
      `-ios predicate string:label == "Continue"`,
    ];
    for (const selector of selectors) {
      try {
        const element = await driver.$(selector);
        if (await element.waitForExist({ timeout: 3000 })) {
          await element.click();
          console.log(`   Continue tapped via: ${selector}`);
          continueTapped = true;
          break;
        }
      } catch {
        // Try next selector
      }
    }
  }

  if (!continueTapped) {
    console.log('   ⚠️ No Continue popup found, proceeding...');
  }
  await wait(2000);

  // === Google OAuth via WebView context ===
  // Switch to the OAuth WebView (Safari's ASWebAuthenticationSession) to click
  // email and consent buttons via CSS/JS. switchContext can occasionally hang
  // on cross-process WebViews, so we wrap it with a timeout and retry.

  await wait(5000); // Wait for Google account chooser to fully load
  if (!process.env.TEST_GOOGLE_ACCOUNT_NAME) {
    throw new Error('Missing required .env variable: TEST_GOOGLE_ACCOUNT_NAME');
  }
  const accountName = process.env.TEST_GOOGLE_ACCOUNT_NAME;
  console.log(`Selecting Account: ${accountName}`);

  // Helper: race a promise against a timeout
  const withTimeout = <T>(promise: Promise<T>, ms: number, label: string): Promise<T> =>
    Promise.race([
      promise,
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms)
      ),
    ]);

  // Switch to OAuth WebView (with timeout + retry)
  let oauthContextId = '';
  for (let attempt = 0; attempt < 3; attempt++) {
    const contexts = await deviceManager.getContexts();
    console.log(`   Contexts: ${JSON.stringify(contexts.map(c => ({ id: c.id, url: c.url?.substring(0, 80) })))}`);
    const oauthWebView = contexts.find(
      c => c.url && (c.url.includes('accounts.google') || c.url.includes('myaccount.google'))
    );

    if (!oauthWebView) {
      console.log(`   Attempt ${attempt + 1}: No OAuth WebView found, waiting...`);
      await wait(3000);
      continue;
    }

    console.log(`   Found OAuth WebView: ${oauthWebView.id}`);
    try {
      await withTimeout(driver.switchContext(oauthWebView.id), 15000, 'switchContext');
      console.log(`   ✅ Switched to OAuth WebView`);
      oauthContextId = oauthWebView.id;
      break;
    } catch (e) {
      console.log(`   ⚠️ switchContext attempt ${attempt + 1} failed: ${(e as Error).message}`);
      // Switch back to native before retrying
      try { await deviceManager.switchToNative(); } catch { /* ignore */ }
      await wait(3000);
    }
  }

  if (!oauthContextId) {
    throw new Error('Failed to switch to OAuth WebView after 3 attempts');
  }

  await wait(2000);

  // --- Click the account email ---
  const webSelectors = [
    `[data-email="${accountName}"]`,
    `[data-identifier="${accountName}"]`,
    `li[data-email="${accountName}"]`,
    `div[data-email="${accountName}"]`,
  ];

  let accountClicked = false;
  for (const sel of webSelectors) {
    try {
      const el = await driver.$(sel);
      if (await el.waitForExist({ timeout: 5000 })) {
        await el.click();
        console.log(`   ✅ Account clicked via: ${sel}`);
        accountClicked = true;
        break;
      }
    } catch { /* next selector */ }
  }

  // JS fallback
  if (!accountClicked) {
    try {
      const found = await driver.execute((email: string) => {
        const dataEl = document.querySelector(`[data-email="${email}"]`);
        if (dataEl) { (dataEl as any).click(); return true; }
        const all = document.querySelectorAll('*');
        for (const el of all) {
          if (el.textContent?.includes(email) && el.children.length === 0) {
            (el as any).click();
            return true;
          }
        }
        return false;
      }, accountName);
      if (found) {
        console.log('   ✅ Account clicked via JS execute');
        accountClicked = true;
      }
    } catch (e) {
      console.log(`   JS execute failed: ${(e as Error).message?.substring(0, 80)}`);
    }
  }

  if (!accountClicked) {
    throw new Error(`Account ${accountName} not found in OAuth WebView`);
  }

  // --- Click consent buttons (Continue → Allow) ---
  // Stay in the SAME WebView context — do NOT re-call switchContext (it can hang).
  // The page navigates within the same context after clicking email.
  for (let attempt = 0; attempt < 4; attempt++) {
    await wait(4000); // Wait for page navigation after click

    // Check if already redirected back to app
    try {
      const url = await withTimeout(driver.getUrl(), 5000, 'getUrl');
      console.log(`   Consent check ${attempt + 1}: URL = ${url?.substring(0, 100)}`);
      if (url?.includes('portal.breeze.in') || url?.includes('callback')) {
        console.log('   ✅ OAuth complete — redirected back to app');
        break;
      }
    } catch (e) {
      console.log(`   getUrl failed: ${(e as Error).message?.substring(0, 60)}`);
      // If getUrl fails, the WebView context may be gone (redirect happened)
      break;
    }

    // JS execute: find and click Continue/Allow buttons
    let buttonClicked = false;
    try {
      const jsResult = await withTimeout(driver.execute(() => {
        const clickables = document.querySelectorAll('button, input[type="submit"], [role="button"], a[href]');
        for (const el of clickables) {
          const text = ((el as any).textContent || (el as any).value || '').trim();
          if (/continue|allow|grant|approve|accept|next/i.test(text)) {
            (el as any).click();
            return `Clicked: "${text}"`;
          }
        }
        const submit = document.querySelector('#submit_approve_access');
        if (submit) { (submit as any).click(); return 'Clicked: #submit_approve_access'; }
        return null;
      }), 5000, 'JS consent');
      if (jsResult) {
        console.log(`   ✅ ${jsResult}`);
        buttonClicked = true;
      }
    } catch (e) {
      console.log(`   JS consent failed: ${(e as Error).message?.substring(0, 60)}`);
    }

    if (!buttonClicked) {
      console.log(`   No consent button found on attempt ${attempt + 1}`);
      break;
    }
  }

  // Wait for redirect and switch back to app WebView
  await wait(5000);

  console.log('Switching back to app WebView...');
  try {
    await deviceManager.switchToWebView();
  } catch (e) {
    console.log('WebView switch failed, retrying...');
    await wait(3000);
    try {
      await deviceManager.switchToWebView();
    } catch {
      console.log('WebView switch failed again, continuing anyway...');
    }
  }
  // Verify
  await assertVisible(driver, '[data-pw="source-connected-Google"]', 'Google Source Connected');
}

/**
 * Setup Shopify Data Source
 * Shopify login involves a web-based flow within WebView
 * TOTP authentication may be needed
 */
export async function setupShopifyDataSource(driver: Browser) {
  console.log('\n===== Setting Up Shopify Data Source =====');
  await clickElement(driver, '[data-pw="connect-Shopify"]');
  await wait(3000);

  // Input Shop Name
  const shopifyShopName = process.env.TEST_SHOPIFY_SHOP_NAME;
  if (!shopifyShopName) {
    throw new Error('Missing required .env variable: TEST_SHOPIFY_SHOP_NAME');
  }
  await fillInput(driver, '[data-pw="input-shop-name"]', shopifyShopName);
  await clickElement(driver, '[data-pw="shopify-connect-button"]');

  await wait(5000);

  // Shopify Login Flow - account selection via native overlay (if Google Identity)
  if (!process.env.TEST_GOOGLE_ACCOUNT_NAME) {
    throw new Error('Missing required .env variable: TEST_GOOGLE_ACCOUNT_NAME');
  }
  const accountName = process.env.TEST_GOOGLE_ACCOUNT_NAME;
  const accountSelected = await tryTapNativeText(driver, accountName, 5000);
  if (!accountSelected) {
    console.log('Account chooser not seen, maybe email entry?');
  }

  await wait(5000);

  // TOTP
  try {
    if (!process.env.TEST_SHOPIFY_TOTP_SECRET) {
      throw new Error('Missing required .env variable: TEST_SHOPIFY_TOTP_SECRET');
    }
    const secret = process.env.TEST_SHOPIFY_TOTP_SECRET;
    console.log('Generating TOTP...');
    const code = generateTOTP(secret);
    // Try web input for TOTP (Shopify uses web-based login)
    if (await isVisible(driver, '#account_tfa_code')) {
      await fillInput(driver, '#account_tfa_code', code);
      // Try to click the login/submit button
      try {
        await clickElement(driver, 'button[type="submit"]');
      } catch {
        console.log('Submit button not found after TOTP entry');
      }
    } else {
      console.log('Web TOTP input not found');
    }
  } catch (e) {
    console.log('TOTP Error: ' + e);
  }

  await wait(5000);
  // "Remind me next time" dialog
  await tryTapNativeText(driver, 'Remind me next time', 2000);

  // Verify
  await assertVisible(driver, '[data-pw="source-connected-Shopify"]', 'Shopify Source Connected', 20000);
}

/**
 * Setup Meta Data Source
 * Meta login may show reconnect prompt or full login flow
 * On iOS, Meta OAuth opens a native browser view (similar to Google)
 * We stay in native context for the entire login flow (no WebView switching)
 */
export async function setupMetaDataSource(driver: Browser) {
  console.log('\n===== Setting Up Meta Data Source =====');
  await clickElement(driver, '[data-pw="connect-Facebook"]');
  await wait(2000);

  // Switch to native context — retry if WDA is temporarily down (ECONNREFUSED)
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await deviceManager.switchToNative();
      console.log('Switched to native context for Meta OAuth');
      break;
    } catch (e) {
      console.log(`   WDA switch attempt ${attempt + 1} failed: ${(e as Error).message?.substring(0, 60)}`);
      if (attempt === 2) throw e;
      await wait(3000); // Wait for WDA to recover
    }
  }

  // Helper to tap native element without switching back to WebView
  const tapNative = async (text: string, timeout: number = 3000): Promise<boolean> => {
    const selectors = [
      `~${text}`,
      `-ios predicate string:label == "${text}"`,
      `-ios predicate string:label CONTAINS "${text}"`,
      `-ios class chain:**/XCUIElementTypeButton[\`label == "${text}"\`]`,
      `-ios class chain:**/XCUIElementTypeStaticText[\`label == "${text}"\`]`,
    ];
    const startTime = Date.now();
    for (const selector of selectors) {
      if (Date.now() - startTime > timeout) break;
      try {
        const element = await driver.$(selector);
        const exists = await element.waitForExist({ timeout: Math.min(timeout - (Date.now() - startTime), 1000) });
        if (exists) {
          await element.click();
          console.log(`   Tapped: "${text}"`);
          return true;
        }
      } catch {
        // Try next selector
      }
    }
    return false;
  };

  // Helper to wait for a native element to appear
  const waitForNative = async (text: string, timeout: number = 5000): Promise<boolean> => {
    const selectors = [
      `~${text}`,
      `-ios predicate string:label == "${text}"`,
      `-ios predicate string:label CONTAINS "${text}"`,
    ];
    const startTime = Date.now();
    while (Date.now() - startTime < timeout) {
      for (const selector of selectors) {
        try {
          const element = await driver.$(selector);
          if (await element.isExisting()) return true;
        } catch { /* next */ }
      }
      await wait(500);
    }
    return false;
  };

  // Helper to try array of button labels in order (easily extensible for new buttons)
  const tryButtonArray = async (buttons: string[], timeout: number = 3000): Promise<boolean> => {
    for (let i = 0; i < buttons.length; i++) {
      const button = buttons[i];
      const clicked = await tapNative(button, timeout);
      if (clicked) {
        console.log(`   ✅ "${button}" tapped`);
        return true;
      }
      if (i < buttons.length - 1) {
        console.log(`   ⏳ "${button}" not found, trying next option...`);
      }
    }
    return false;
  };

  // Define reconnect/continue buttons array — add new buttons here as needed
  const reconnectButtons = ['Continue', 'Reconnect'];

  // Helper to try reconnect/continue buttons (or any in the reconnectButtons array)
  const tryReconnectOrContinue = async (timeout: number = 3000): Promise<boolean> => {
    return await tryButtonArray(reconnectButtons, timeout);
  };

  // Step 1: Handle system alert popup (Cancel / Continue)
  console.log('Looking for Continue button on native popup...');
  let continueTapped = false;

  // Approach 1: Use Appium's alert accept (most reliable for system alerts)
  try {
    await wait(3000); // Extra wait for WDA stability after Google OAuth
    const alertText = await driver.getAlertText();
    console.log(`   Alert detected: "${alertText}"`);
    await driver.acceptAlert();
    console.log('   Continue tapped via alert accept');
    continueTapped = true;
  } catch (e) {
    const msg = (e as Error).message || '';
    if (msg.includes('ECONNREFUSED')) {
      // WDA recovery — wait and retry
      console.log('   WDA connection lost, waiting for recovery...');
      await wait(5000);
      try {
        const alertText = await driver.getAlertText();
        console.log(`   Alert detected (retry): "${alertText}"`);
        await driver.acceptAlert();
        console.log('   Continue tapped via alert accept (retry)');
        continueTapped = true;
      } catch {
        console.log('   Alert retry also failed, trying button selectors...');
      }
    } else {
      console.log('   No alert detected via getAlertText, trying button selectors...');
    }
  }

  // Approach 2: Fallback to native button tap
  if (!continueTapped) {
    continueTapped = await tapNative('Continue', 5000);
    if (continueTapped) {
      console.log('   Continue tapped via native button');
    } else {
      console.log('   No Continue popup found, proceeding...');
    }
  }
  await wait(3000);

  // Helper: enter email and password
  const enterCredentials = async () => {
    const email = process.env.TEST_META_EMAIL;
    const password = process.env.TEST_META_PASSWORD;
    if (!email || !password) {
      throw new Error('Missing required .env variables: TEST_META_EMAIL and/or TEST_META_PASSWORD');
    }

    // Enter email
    console.log('Entering email...');
    await waitForNative('Mobile number or email', 5000);
    try {
      const emailField = await driver.$('//XCUIElementTypeTextField');
      if (await emailField.waitForExist({ timeout: 5000 })) {
        await emailField.click();
        await wait(300);
        await emailField.clearValue();
        await emailField.setValue(email);
        console.log('   Email entered');
      }
    } catch (e) {
      console.log('   Email entry failed: ' + (e as Error).message);
    }
    await wait(500);

    // Dismiss keyboard by tapping the Facebook logo
    console.log('   Dismissing keyboard...');
    try {
      const fbLogo = await driver.$('~Facebook from Meta');
      if (await fbLogo.isExisting()) {
        await fbLogo.click();
        console.log('   Keyboard dismissed via Facebook logo');
      } else {
        await driver.execute('mobile: tap', { x: 200, y: 100 });
        console.log('   Keyboard dismissed via coordinate tap');
      }
    } catch {
      try { await driver.execute('mobile: tap', { x: 200, y: 100 }); } catch { /* ignore */ }
    }
    await wait(500);

    // Enter password
    console.log('Entering password...');
    try {
      const passwordField = await driver.$('//XCUIElementTypeSecureTextField');
      if (await passwordField.waitForExist({ timeout: 5000 })) {
        await passwordField.click();
        await wait(300);
        await passwordField.clearValue();
        await passwordField.setValue(password);
        console.log('   Password entered');
      }
    } catch (e) {
      console.log('   Password entry failed: ' + (e as Error).message);
    }
    await wait(500);

    // Dismiss keyboard again
    console.log('   Dismissing keyboard...');
    try {
      const fbLogo = await driver.$('~Facebook from Meta');
      if (await fbLogo.isExisting()) {
        await fbLogo.click();
      } else {
        await driver.execute('mobile: tap', { x: 200, y: 100 });
      }
    } catch {
      try { await driver.execute('mobile: tap', { x: 200, y: 100 }); } catch { /* ignore */ }
    }
    await wait(500);

    // Tap login button
    console.log('Clicking Log in button...');
    const loggedIn = await tapNative('Log in', 5000) || await tapNative('Log In', 3000);
    if (loggedIn) {
      console.log('   Login tapped');
    } else {
      console.log('   Login button not found');
    }
    await wait(3000);
  };

  // Step 2: Check for Continue/Reconnect option first (previously connected account)
  console.log('🔄 Checking for Continue/Reconnect option...');
  await wait(3000); // Give UI time to render before attempting click
  const savedProfileVisibleBeforeReconnect = await waitForNative('Use another profile', 1200);
  let reconnected = false;

  if (savedProfileVisibleBeforeReconnect) {
    console.log('👤 "Use another profile" is present, skipping Continue/Reconnect checks');
  } else {
    reconnected = await tryReconnectOrContinue(3000);
  }

  if (!reconnected) {
    const savedProfileVisibleRetry = await waitForNative('Use another profile', 800);
    if (!savedProfileVisibleRetry) {
      console.log('   ⏳ First check didn\'t find Continue/Reconnect, waiting and retrying...');
      await wait(2000);
      reconnected = await tryReconnectOrContinue(3000);
    } else {
      console.log('👤 "Use another profile" appeared, skipping Continue/Reconnect retry');
    }
  }

  if (reconnected) {
    console.log('✅ Reconnected to existing Meta account');
  } else {
    // Step 3: Check for "Use another profile" or proceed to manual login
    console.log('🔄 Checking for saved profile screen...');
    const savedProfileExists = await tapNative('Use another profile', 3000);

    if (savedProfileExists) {
      console.log('👤 Saved profile found, switching to manual login...');
    }

    // Step 4: Manual login flow
    console.log('🆕 Meta login flow...');
    await enterCredentials();

    // Step 5: Handle post-login dialogs (only needed after manual login)
    console.log('🔄 Handling post-login dialogs...');

    let reconnectAfterLogin = await tryReconnectOrContinue(5000);

    if (!reconnectAfterLogin) {
      console.log('   ⏳ First check didn\'t find Continue/Reconnect, waiting and retrying...');
      await wait(2000);
      reconnectAfterLogin = await tryReconnectOrContinue(3000);
    }

    if (reconnectAfterLogin) {
      console.log('✅ Clicked Continue/Reconnect button after login');
    } else {
      // Handle other dialogs (Save, Continue, Reconnect, etc.)
      await tapNative('Save', 2000);
      await tryReconnectOrContinue(3000);
      await tryReconnectOrContinue(3000);
      await tapNative('Save', 2000);
      await tapNative('Got it', 2000);
      await tapNative('OK', 2000);

      const finalAttempt = await tryReconnectOrContinue(3000);
      if (!finalAttempt) {
        console.log('   ⏳ Final retry for Continue/Reconnect...');
        await wait(2000);
        await tryReconnectOrContinue(3000);
      }
      console.log('✅ Post-login dialogs handled');
    }
  }

  // Wait for OAuth to complete and return to app
  await wait(5000);

  // Switch back to WebView for verification
  console.log('Switching back to WebView...');
  try {
    await deviceManager.switchToWebView();
  } catch {
    console.log('WebView switch failed, retrying...');
    await wait(3000);
    await deviceManager.switchToWebView();
  }

  // Verify — frontend source name is 'Facebook'
  await assertVisible(driver, '[data-pw="source-connected-Facebook"]', 'Meta Source Connected', 15000);
}

/**
 * Check Tool Function - test a prompt and verify response
 */
async function testToolPrompt(driver: Browser, prompt: string, tool: string): Promise<boolean> {
  console.log(`\nTesting: ${tool} with prompt: "${prompt}"`);
  try {
    await fillInput(driver, '[testid="ask-follow-up-questions"]', prompt);
    await clickElement(driver, '[data-pw="send-text"]');

    // Polling logic - wait for response
    console.log('Waiting for response...');
    await wait(2000);

    // Wait for processing indicator to appear then disappear
    try {
      const processingEl = await driver.$('[data-pw="ai-chat-processing-indicator"]');
      await processingEl.waitForDisplayed({ timeout: 5000 });
      await processingEl.waitForDisplayed({ timeout: 20000, reverse: true });
    } catch {}

    // Get last response
    const responses = await driver.$$('[data-pw="ai-chat-response"]');
    if (responses.length > 0) {
      const lastResponse = responses[responses.length - 1];
      const text = await lastResponse.getText();
      console.log(`Response: ${text.substring(0, 100)}...`);

      // Check for failure keywords
      const failures = ['cannot', 'unable', "don't have access", 'error'];
      if (failures.some((f) => text.toLowerCase().includes(f))) {
        console.log('Potential failure in response');
        return false;
      }
      return true;
    }
    return false;
  } catch (e) {
    console.log(`Tool test failed: ${e}`);
    return false;
  }
}

/**
 * Check Google Tools
 */
export async function checkGoogleTools(driver: Browser) {
  const prompts = [{ p: 'Show me all my campaigns', t: 'list_campaigns' }];
  for (const item of prompts) await testToolPrompt(driver, item.p, item.t);
}

/**
 * Check Shopify Tools
 */
export async function checkShopifyTools(driver: Browser) {
  const prompts = [{ p: 'Show me products running low', t: 'getLowStockProducts' }];
  for (const item of prompts) await testToolPrompt(driver, item.p, item.t);
}

/**
 * Check Meta Tools
 */
export async function checkMetaTools(driver: Browser) {
  const prompts = [{ p: 'Show me my ad accounts', t: 'get_ad_accounts' }];
  for (const item of prompts) await testToolPrompt(driver, item.p, item.t);
}
