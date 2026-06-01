/**
 * Login Flow Helper
 *
 * Handles: Login button → Phone number → OTP → Home screen
 */

import { Browser } from 'webdriverio';
import { AppLocators } from '../locators/app.locators.js';
import { config } from '../config/test.config.js';
import { clickElement, isVisible, wait } from '../utils/element-helpers.js';

// Use config timeouts - no hardcoded values
const {
  otpTimeout: OTP_TIMEOUT,
  pollInterval: POLL_INTERVAL,
  defaultTimeout: DEFAULT_TIMEOUT,
} = config.timeouts;

/**
 * Wait for user to manually enter OTP
 * Polls for OTP screen to disappear (otp-sent-message no longer visible)
 */
async function waitForManualOTPEntry(driver: Browser): Promise<void> {
  console.log('\n📱 OTP Required - Please enter OTP manually on your phone');
  console.log(`⏱️ Checking every ${POLL_INTERVAL / 1000}s (max ${OTP_TIMEOUT / 1000}s)...`);

  const startTime = Date.now();

  while (Date.now() - startTime < OTP_TIMEOUT) {
    // Check if OTP screen is still visible - when it disappears, login is complete
    const isOtpScreenVisible = await isVisible(driver, AppLocators.login.otpSentMessage);

    if (!isOtpScreenVisible) {
      console.log('✅ OTP screen closed - Login successful!');
      return;
    }

    await wait(POLL_INTERVAL);
    console.log(
      `   ⏳ Waiting for OTP... (${Math.round((Date.now() - startTime) / 1000)}s elapsed)`
    );
  }

  console.log('ℹ️ OTP timeout reached, continuing anyway...');
}

/**
 * Run the complete login flow
 */
export async function runLoginFlow(
  driver: Browser,
  phoneNumber: string = config.testData.phoneNumber
): Promise<void> {
  console.log('\n🎬 ===== STARTING LOGIN FLOW =====');

  await wait(5000);

  // Click login button (index 1 = second button, the visible one in body)
  await clickElement(driver, AppLocators.login.loginButton, 1);
  console.log('✅ Login button clicked');

  await wait(2000);

  // Enter Phone Number
  console.log(`📱 Entering phone number: ${phoneNumber}`);

  // Click the label to focus the input field
  await clickElement(driver, AppLocators.login.mobileInput);
  await wait(500);

  // Now interact with the actual input field
  const phoneInput = await driver.$(AppLocators.login.phoneInputField);
  await phoneInput.waitForExist();

  // Use JavaScript to set value directly to avoid keystroke-by-keystroke input
  // which can trigger auto-submit multiple times on iOS WebViews
  await driver.execute(
    (selector: string, value: string) => {
      const input = document.querySelector(selector) as HTMLInputElement;
      if (input) {
        const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
          window.HTMLInputElement.prototype,
          'value'
        )?.set;
        nativeInputValueSetter?.call(input, value);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }
    },
    AppLocators.login.phoneInputField,
    phoneNumber
  );
  console.log('✅ Mobile number entered');

  await wait(1000);
  console.log('✅ Continue button auto-triggered');

  // OTP screen - wait for it to appear first
  console.log('\n🔐 Waiting for OTP screen to load...');

  // Poll until OTP screen appears (max 30 seconds)
  const otpWaitStart = Date.now();
  const OTP_SCREEN_TIMEOUT = 30000;
  let otpScreenAppeared = false;

  while (Date.now() - otpWaitStart < OTP_SCREEN_TIMEOUT) {
    const otpScreenVisible = await isVisible(driver, AppLocators.login.otpSentMessage);
    if (otpScreenVisible) {
      const otpElement = await driver.$(AppLocators.login.otpSentMessage);
      const otpText = await otpElement.getText();
      console.log(`✅ OTP screen confirmed: "${otpText}"`);
      otpScreenAppeared = true;
      break;
    }
    console.log(`   ⏳ OTP screen not yet visible... (${Math.round((Date.now() - otpWaitStart) / 1000)}s elapsed)`);
    await wait(2000);
  }

  if (!otpScreenAppeared) {
    console.log('⚠️ OTP screen did not appear within 30s, continuing anyway...');
  }

  // Wait for manual OTP entry - polls until OTP screen disappears
  await waitForManualOTPEntry(driver);

  await wait(2000);
  console.log('✅ Login Flow Completed');
}

/**
 * Validate that user is logged in (OTP screen gone, home screen loaded)
 */
export async function validateLoggedIn(driver: Browser): Promise<void> {
  // Check OTP screen is gone
  const otpScreenVisible = await isVisible(driver, AppLocators.login.otpSentMessage);
  if (otpScreenVisible) {
    throw new Error('OTP screen still visible - login may have failed');
  }

  // Wait for home screen greeting ("Hey {Name}!") to confirm page loaded
  const greetHi = await driver.$(AppLocators.demo.greetHi);
  await greetHi.waitForDisplayed({ timeout: 20000 });
  const greetText = await greetHi.getText();
  console.log(`✅ Home screen loaded - Greeting: "${greetText}"`);

  // Confirm merchant initial button is visible (header rendered)
  const merchantInitial = await driver.$(AppLocators.home.merchantInitial);
  await merchantInitial.waitForDisplayed({ timeout: 10000 });
  console.log('✅ Merchant initial button visible');
}

export default { runLoginFlow, validateLoggedIn };
