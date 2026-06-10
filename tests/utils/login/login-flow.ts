/**
 * Unified Login Flow
 *
 * Works on both Android (Playwright Page) and iOS (WebdriverIO Page proxy).
 *
 * AUTO_OTP=true  → automatically fills OTP from TEST_OTP env var
 * AUTO_OTP=false → waits for manual OTP entry (polls until home screen appears)
 */

import type { Page } from '@playwright/test';
import { PLATFORM } from '../../config/platform.config.js';
import { requireEnvVar } from '../env-validation.js';
import { isVisible, wait } from '../element-helpers.js';

const DEFAULT_OTP = requireEnvVar('TEST_OTP');
const USE_AUTO_OTP = requireEnvVar('AUTO_OTP') === 'true';
const OTP_TIMEOUT = 60000;
const POLL_INTERVAL = 10000;

// ── OTP entry ─────────────────────────────────────────────────────────────

async function enterOTP(page: Page, otp: string = DEFAULT_OTP): Promise<void> {
  console.log(`\n🔢 Entering OTP: ${otp}`);

  // Try Playwright API (Android)
  try {
    const otpInputs = (page as any).locator('[data-pw="one-time-otp"]');
    if (typeof otpInputs?.count === 'function') {
      const inputCount = await otpInputs.count();
      if (inputCount > 0) {
        for (let i = 0; i < Math.min(otp.length, inputCount); i++) {
          await otpInputs.nth(i).fill(otp[i]);
          await (page as any).waitForTimeout?.(100);
        }
        console.log('✅ OTP entered');
        await (page as any).waitForTimeout?.(2000);
        return;
      }
    }
  } catch {
    // Fall through to WebdriverIO path
  }

  // WebdriverIO path (iOS)
  const driver = page as any;
  const inputs = await driver.$$('[data-pw="one-time-otp"]');
  for (let i = 0; i < Math.min(otp.length, inputs.length); i++) {
    await inputs[i].setValue(otp[i]);
    await wait(100);
  }
  console.log('✅ OTP entered');
  await wait(2000);
}

async function waitForManualOTPEntry(page: Page): Promise<void> {
  console.log('\n📱 OTP Required - Please enter OTP manually on your phone');
  console.log(`⏱️ Checking every ${POLL_INTERVAL / 1000}s (max ${OTP_TIMEOUT / 1000}s)...`);

  const HOME_SCREEN_SELECTOR = '[data-pw="v2-merchant-initial"]';
  const startTime = Date.now();

  while (Date.now() - startTime < OTP_TIMEOUT) {
    // After login, greet-hi changes from "Hey there!" to the merchant's actual name
    const greetText = await (page as any).locator('[data-pw="greet-hi"]').first().textContent().catch(() => 'Hey there!');
    const greeting = String(greetText ?? '').trim();
    const isLoggedIn = greeting.length > 0 && !greeting.includes('Hey there!');
    if (isLoggedIn) {
      console.log(`✅ Home screen detected (greeting: "${greeting}") - OTP entry successful!`);
      return;
    }
    await wait(POLL_INTERVAL);
    console.log(`   ⏳ Waiting for OTP... (${Math.round((Date.now() - startTime) / 1000)}s elapsed)`);
  }

  console.log('⚠️ OTP timeout reached, continuing anyway...');
}

// ── Google sign-in dialog ─────────────────────────────────────────────────

async function dismissGoogleSignInDialog(page: Page, deviceOrDriver?: unknown): Promise<void> {
  if (PLATFORM === 'android' && deviceOrDriver) {
    try {
      // Playwright Android: tap native Cancel button
      const device = deviceOrDriver as any;
      const canceled = await device
        .tap({ text: 'Cancel' }, { timeout: 3000 })
        .then(() => true)
        .catch(() => false);
      console.log(canceled ? '✅ Google Sign-in canceled' : 'ℹ️ No Google Sign-in dialog');
      if (canceled) await wait(2000);
    } catch {
      // No dialog
    }
  }
}

// ── Main login flow ───────────────────────────────────────────────────────

/**
 * Run the complete login flow.
 *
 * @param page         - Playwright Page or WebdriverIO Page proxy
 * @param phoneNumber  - Phone number to log in with
 * @param otp          - OTP to use (defaults to TEST_OTP env var)
 * @param deviceOrDriver - AndroidDevice (for native dialog dismissal) — optional on iOS
 */
export async function runLoginFlow(
  page: Page,
  phoneNumber: string,
  otp: string = DEFAULT_OTP,
  deviceOrDriver?: unknown
): Promise<void> {
  console.log('\n🎬 ===== STARTING LOGIN FLOW =====');

  // Dismiss native Google Sign-in dialog (Android only)
  await dismissGoogleSignInDialog(page, deviceOrDriver);
  await wait(2000);

  // Enter phone number
  console.log(`📱 Entering phone number: ${phoneNumber}`);

  // Try Playwright path
  try {
    const phoneInput = (page as any).locator('input[name="telephone"]').first();
    if (typeof phoneInput?.waitFor === 'function') {
      await phoneInput.waitFor({ timeout: 10000 });
      await phoneInput.fill(phoneNumber);
      console.log('✅ Mobile number entered');
      await (page as any).waitForTimeout?.(1000);
    }
  } catch {
    // WebdriverIO path
    const driver = page as any;
    const input = await driver.$('input[name="telephone"]');
    await input.waitForDisplayed({ timeout: 10000 });
    await input.clearValue();
    await input.setValue(phoneNumber);
    console.log('✅ Mobile number entered');
    await wait(1000);
  }

  // Wait for OTP screen
  console.log('\n🔐 Waiting for OTP screen...');
  await wait(3000);

  const otpScreenVisible = await isVisible(page, '[testid="otp-sent-message"]');
  console.log(otpScreenVisible ? '✅ OTP screen confirmed' : 'ℹ️ OTP screen not verified, continuing anyway');

  // Fill or wait for OTP
  if (USE_AUTO_OTP) {
    console.log('🤖 Auto OTP mode enabled (AUTO_OTP=true)');
    await enterOTP(page, otp);
  } else {
    console.log('👤 Manual OTP mode (set AUTO_OTP=true to auto-fill)');
    await waitForManualOTPEntry(page);
  }

  // Verify login succeeded: greet-hi should no longer say "Hey there!" after login
  await wait(3000);
  const greetText = await (page as any).locator('[data-pw="greet-hi"]').first().textContent().catch(() => 'Hey there!');
  if (!greetText || String(greetText).includes('Hey there!')) {
    throw new Error(`⚠️ Still showing demo greeting "${String(greetText).trim()}" — login may not have completed`);
  }

  await wait(2000);
  console.log('✅ Login Flow Completed');
}

/**
 * Validate that the user is logged in (home screen is showing, no login button).
 */
export async function validateLoggedIn(page: Page): Promise<void> {
  const loginVisible = await isVisible(page, '[data-pw="login-button"]');
  if (loginVisible) {
    throw new Error('Login button is still visible — user does not appear to be logged in');
  }
  console.log('✅ User is logged in');
}
