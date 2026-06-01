import { AndroidDevice, Page, TestInfo, expect } from '@playwright/test';
import { requireEnvVar } from '../env-validation';
import { visualCheckpoint } from '../visual-checkpoint';

// OTP configuration from environment variables
const DEFAULT_OTP = requireEnvVar('TEST_OTP'); // Default test OTP
const OTP_TIMEOUT = 60000; // 1 minute max wait for OTP
const POLL_INTERVAL = 10000; // Check every 10 seconds

// Set AUTO_OTP=true to enable automatic OTP entry (e.g., in test server scripts)
const USE_AUTO_OTP = requireEnvVar('AUTO_OTP')==='true';

/**
 * Automatically enter OTP into the 4 input fields
 */
async function enterOTP(page: Page, otp: string = DEFAULT_OTP): Promise<void> {
    console.log(`\n🔢 Entering OTP: ${otp}`);
    
    const otpInputs = page.locator('[data-pw="one-time-otp"]');
    const inputCount = await otpInputs.count();
    
    if (inputCount !== 4) {
        console.log(`⚠️ Expected 4 OTP inputs, found ${inputCount}`);
    }
    
    // Enter each digit into corresponding input field
    for (let i = 0; i < Math.min(otp.length, inputCount); i++) {
        await otpInputs.nth(i).fill(otp[i]);
        await page.waitForTimeout(100); // Small delay between inputs
    }
    
    console.log('✅ OTP entered');
    
    // Wait a moment for the button to become enabled
    await page.waitForTimeout(2000);
    console.log('✅ OTP submitted');


}

/**
 * Wait for user to manually enter OTP on device (fallback)
 * Polls for home screen detection
 */
async function waitForManualOTPEntry(page: Page): Promise<void> {
    console.log('\n📱 OTP Required - Please enter OTP manually on your phone');
    console.log(`⏱️ Checking every ${POLL_INTERVAL / 1000}s (max ${OTP_TIMEOUT / 1000}s)...`);

    const startTime = Date.now();

    while (Date.now() - startTime < OTP_TIMEOUT) {
        // Use isVisible() for polling - it returns boolean without throwing
        const isLoginVisible = await page.locator('[data-pw="login-button"]').nth(0).isVisible();
        
        if (!isLoginVisible) {
            console.log('✅ Home screen detected - OTP entry successful!');
            return;
        }

        await page.waitForTimeout(POLL_INTERVAL);
        console.log(`   ⏳ Waiting for OTP... (${Math.round((Date.now() - startTime) / 1000)}s elapsed)`);
    }

    console.log('⚠️ OTP timeout reached, continuing anyway...');
}

/**
 * Run the complete login flow
 */
export async function runLoginFlow(page: Page, device: AndroidDevice, phoneNumber: string, otp: string = DEFAULT_OTP, testInfo?: TestInfo): Promise<void> {
    console.log('\n🎬 ===== STARTING LOGIN FLOW =====');

    // Handle Google Sign-in dialog (Native)
    const canceled = await device.tap({ text: 'Cancel' }, { timeout: 3000 }).then(() => true).catch(() => false);
    console.log(canceled ? '✅ Google Sign-in canceled' : 'ℹ️ No Google Sign-in dialog');
    if (canceled) await page.waitForTimeout(2000);

    await page.waitForTimeout(2000);

    // Enter Phone Number
    console.log(`📱 Entering phone number: ${phoneNumber}`);
    const phoneInput = page.locator('input[name="telephone"]').first();
    await phoneInput.waitFor({ timeout: 10000 });
    await phoneInput.fill(phoneNumber);
    console.log('✅ Mobile number entered');

    await page.waitForTimeout(1000);
    console.log('✅ Continue button auto-triggered');

    // OTP screen
    console.log('\n🔐 Waiting for OTP screen...');
    await page.waitForTimeout(3000);

    const otpScreenVisible = await page.locator('[testid="otp-sent-message"]').first().isVisible({ timeout: 10000 }).catch(() => false);
    console.log(otpScreenVisible ? '✅ OTP screen confirmed' : 'ℹ️ OTP screen not verified, continuing anyway');

    // ── Visual checkpoint: OTP entry screen ──────────────────────────────────
    if (testInfo && otpScreenVisible) {
        await visualCheckpoint(page, 'otp-screen', testInfo);
    }

    // Use automatic OTP entry if AUTO_OTP env var is set, otherwise wait for manual entry
    if (USE_AUTO_OTP) {
        console.log('🤖 Auto OTP mode enabled (AUTO_OTP=true)');
        await enterOTP(page, otp);
    } else {
        console.log('👤 Manual OTP mode (set AUTO_OTP=true to auto-fill)');
        await waitForManualOTPEntry(page);
    }

    // Wait for login to complete (home screen should appear)
    await page.waitForTimeout(3000);
    
    // Verify login succeeded by checking login button is no longer visible
    const loginStillVisible = await page.locator('[data-pw="login-button"]').nth(0).isVisible().catch(() => false);
    if (loginStillVisible) {
        throw new Error('⚠️ Login button still visible, login may not have completed');
    }

    await page.waitForTimeout(2000);
    console.log('✅ Login Flow Completed');
}

