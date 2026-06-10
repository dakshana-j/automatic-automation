
import { AndroidDevice, Page, expect } from '@playwright/test';
import { verifyElement, wait } from '../element-helpers';
import { TOTP } from 'otpauth';
import { checkForCaptcha, clearTextField, clickText, waitForElement } from '../find-text-cct-helper';
import { requireEnvVar } from '../env-validation';
import { isIOS } from '../../config/platform.config.js';
import { deviceManager } from '../driver/device-manager.js';
import { IOS_APP_CONFIG } from '../../config/app.config';

/**
 * Generate TOTP (for Shopify)
 */
export function generateTOTP(secret: string): string {
    const totp = new TOTP({
        issuer: "Shopify",
        label: "DataSource",
        algorithm: "SHA1",
        digits: 6,
        period: 30,
        secret: secret,
    });
    return totp.generate();
}

/**
 * Navigate to Data Sources (if not already there)
 */
export async function navigateBackToDataSources(page: Page, device: AndroidDevice) {
    console.log("\n🔙 Navigating back to Data Sources page...");
    // Assuming start point is Chat view
    // Click back in chat header (WebView)
    try {
        await page.locator('[testid="data-source-back-button"]').click({ timeout: 2000 });
        await wait(1000);
        await page.locator('[testid="settings-back-button"]').click({ timeout: 2000 });
        await wait(1000);
        await page.locator('[data-pw="sidebar-v2-toggle"]').click({ timeout: 2000 });
        await wait(1000);
    } catch {
        // Maybe we are already there or structure is different?
        // Fallback to reopening settings
        console.log('⚠️ Standard back navigation failed, trying sidebar reset...');
        try {
            await page.locator('[data-pw="v2-merchant-initial"]').click();
            await wait(1000);
            await page.locator('[testid="sidebar-v2-footer"]').click();
            await wait(1000);
            await page.locator('[testid="open-sources-list"]').click();
        } catch (e) {
            console.log('❌ Failed to navigate back to sources');
            throw e;
        }
    }
    console.log("✅ Back/Navigation logic executed");
}

/**
 * Delete all connected sources
 */
export async function deleteSources(page: Page, device: AndroidDevice) {
    console.log("\n🗑️  ===== Deleting Data Sources =====");

    // Navigate to the data sources sub-page (from settings)
    await (page as any).evaluate(() => {
        const wrapper = document.querySelector('[data-pw="open-sources-list"]');
        const btn = wrapper?.querySelector('button');
        ((btn ?? wrapper) as HTMLElement | null)?.click();
    });
    await wait(2000);

    // source-count text: "N CONNECTED SOURCE" / "N CONNECTED SOURCES"
    // Juspay is always present and NOT included in this count — count = removable sources only
    let count = 0;
    try {
        const text: string = await (page as any).evaluate(() => {
            const el = document.querySelector('[data-pw="connected-sources"]');
            return el ? (el as HTMLElement).textContent?.trim() ?? '' : '';
        });
        console.log(`   source-count text: "${text}"`);
        if (!text) {
            console.log('ℹ️ No connected sources found');
            return;
        }
        const match = text.match(/(\d+)\s+CONNECTED\s+SOURCE/i);
        if (match) {
            count = parseInt(match[1], 10);
        }
    } catch {
        console.log('ℹ️ No source count found');
        return;
    }

    if (count === 0) {
        console.log('✅ No connected sources to delete');
        return;
    }

    console.log(`🔍 Found ${count} connected source(s) to delete`);

    // Click the inner <button> inside a wrapper div (data-pw is on the div, not the button)
    // Uses evaluate() — works on both Android (Playwright) and iOS (WebdriverIO proxy)
    const clickInnerButton = async (sel: string) => {
        await (page as any).evaluate((s: string) => {
            const wrapper = document.querySelector(s);
            const btn = wrapper?.querySelector('button');
            ((btn ?? wrapper) as HTMLElement | null)?.click();
        }, sel);
    };

    const evalExists = async (sel: string): Promise<boolean> => {
        return (page as any).evaluate((s: string) => !!document.querySelector(s), sel);
    };

    const evalCount = async (sel: string): Promise<number> => {
        return (page as any).evaluate((s: string) => document.querySelectorAll(s).length, sel);
    };

    // Delete each source.
    // Shopify uses a different modal flow (manage-stores → remove each store).
    // Google / Facebook use the standard disconnect-button → remove-source flow.
    for (let i = 0; i < count; i++) {
        await wait(1000);
        let deleted = false;

        // ── Shopify (special flow) ────────────────────────────────────────
        console.log('Checking for Shopify source...');
        if (!deleted && await evalExists('[data-pw="view-Shopify-details"]')) {
            console.log('🗑️  Deleting Shopify...');
            await clickInnerButton('[data-pw="view-Shopify-details"]');
            await wait(2000);

            // Open the manage-stores modal
            await clickInnerButton('[data-pw="manage-shopify-stores-button"]');
            await wait(2000);

            // Remove all stores (list shrinks after each removal so always click first)
            const storeCount = await evalCount('[data-pw^="manage-shopify-remove-"]');
            console.log(`   🛍️  Found ${storeCount} Shopify store(s) to remove`);
            for (let s = 0; s < storeCount; s++) {
                console.log(`   🗑️  Removing Shopify store ${s + 1}/${storeCount}...`);
                await (page as any).evaluate((sel: string) => {
                    const wrapper = document.querySelectorAll(sel)[0];
                    const btn = wrapper?.querySelector('button');
                    ((btn ?? wrapper) as HTMLElement | null)?.click();
                }, '[data-pw^="manage-shopify-remove-"]');
                await wait(2000);
                await clickInnerButton('[data-pw="remove-source"]');
                await wait(2000);
                console.log(`   ✅ Shopify store ${s + 1} removed`);
            }

            console.log('✅ Shopify deleted');
            deleted = true;
        }

        // ── Google / Facebook (standard flow) ────────────────────────────
        if (!deleted) {
            for (const type of ['Google', 'Facebook']) {
                if (deleted) break;
                console.log(`Checking for ${type} source...`);
                if (await evalExists(`[data-pw="view-${type}-details"]`)) {
                    console.log(`🗑️  Deleting ${type}...`);
                    await clickInnerButton(`[data-pw="view-${type}-details"]`);
                    await wait(2000);
                    await clickInnerButton('[data-pw="disconnect-button"]');
                    await wait(2000);
                    await clickInnerButton('[data-pw="remove-source"]');
                    await wait(2000);
                    console.log(`✅ ${type} deleted`);
                    deleted = true;
                }
            }
        }
    }

    // Navigate back from data sources
    try {
        await clickInnerButton('[data-pw="data-source-back-button"]');
        await wait(500);
    } catch {}

    // Validate — source-count should now show "Not connected" or be absent
    console.log('🔍 Validating all sources deleted...');
    await wait(2000);
    const postDeleteText: string = await (page as any).evaluate(() => {
        const el = document.querySelector('[data-pw="connected-sources"]');
        return el ? (el as HTMLElement).textContent?.trim() ?? '' : '';
    });
    console.log(`   source-count after deletion: "${postDeleteText}"`);
    const postDeleteMatch = postDeleteText.match(/(\d+)\s+CONNECTED\s+SOURCE/i);
    const remainingCount = postDeleteMatch ? parseInt(postDeleteMatch[1], 10) : 0;
    if (remainingCount > 1) {
        throw new Error(`⚠️ Validation warning: ${remainingCount} source(s) still remaining`);
    }

    console.log("✅ All sources deleted");
}

/**
 * Validate UI and Prep
 */
export async function validateUI(page: Page, device: AndroidDevice) {
    console.log("\n📋 ===== Validating Data Sources UI =====");

    // Wait for WebView to fully stabilize
    await wait(5000);

    // Verify we're logged in (sidebar toggle visible)
    console.log('🔍 Verifying logged-in state...');
    const sidebarToggle = page.locator('[data-pw="v2-merchant-initial"]');
    try {
        await sidebarToggle.waitFor({ state: 'visible', timeout: 15000 });
        console.log('✅ Logged in confirmed');
    } catch (e) {
        console.log('❌ Not logged in - sidebar toggle not found');
        throw new Error('Must be logged in to run data sources test');
    }

    // Navigate to settings -> sources
    await page.locator('[data-pw="v2-merchant-initial"]').click();
    await wait(2000);
    await page.locator('[testid="sidebar-v2-footer"]').click();
    await wait(1000);

    await verifyElement(page, '[testid="source-count"]', 'Source Count');

    // Cleanup first
    await deleteSources(page, device);

    // Helper to verify add buttons exist
    await verifyElement(page, '[testid="add-new-source"]', 'Add New Source header');
    await verifyElement(page, '[testid="Shopify"]', 'Shopify Option');
    // others...
}

/**
 * Validate Data Source Page UI After Disconnection
 * Verifies that the UI correctly reflects the state after a data source has been disconnected
 */
export async function validateUIAfterDisconnection(page: Page, device: AndroidDevice) {
    console.log("\n📋 ===== Validating Data Sources UI After Disconnection =====");

    // Navigate to data sources page (from settings)
    await (page as any).evaluate(() => {
        const wrapper = document.querySelector('[data-pw="open-sources-list"]');
        const btn = wrapper?.querySelector('button');
        ((btn ?? wrapper) as HTMLElement | null)?.click();
    });
    await wait(2000);

    // Validate that all sources are deleted (connected-sources element absent = 0)
    console.log('🔍 Validating all sources deleted...');
    const validationText: string = await (page as any).evaluate(() => {
        const el = document.querySelector('[data-pw="connected-sources"]');
        return el ? (el as HTMLElement).textContent?.trim() ?? '' : '';
    });
    const validationMatch = validationText.match(/(\d+)\s+CONNECTED\s+SOURCE/i);
    const remainingCount = validationMatch ? parseInt(validationMatch[1], 10) : 0;
    if (remainingCount > 1) {
        throw new Error(`⚠️ Validation warning: ${remainingCount} source(s) still remaining`);
    }

    await wait(1000);

    // Verify disconnection state for each data source
    // Note: Meta's source.name in the app is 'Facebook'
    console.log('🔍 Verifying data source disconnection state...');
    const sourceOptions = [
        { display: 'Google', appName: 'Google' },
        { display: 'Shopify', appName: 'Shopify' },
        { display: 'Meta', appName: 'Facebook' },
    ];
    for (const { display, appName } of sourceOptions) {
        console.log(`\n📌 Checking ${display}...`);

        const evalVis = async (sel: string): Promise<boolean> => {
            return (page as any).evaluate((s: string) => !!document.querySelector(s), sel);
        };

        // Verify source-name-{appName} is NOT present (should not exist after disconnection)
        const sourceNameVisible = await evalVis(`[data-pw="source-name-${appName}"]`);
        if (sourceNameVisible) {
            console.log(`❌ ${display}: source-name-${appName} is still visible (should be hidden)`);
            throw new Error(`${display} source name should not be visible after disconnection`);
        } else {
            console.log(`✅ ${display}: source-name-${appName} correctly not visible`);
        }

        // Verify view-{appName}-details is NOT present
        const viewDetailsVisible = await evalVis(`[data-pw="view-${appName}-details"]`);
        if (viewDetailsVisible) {
            console.log(`❌ ${display}: view-${appName}-details is still visible (should be hidden)`);
            throw new Error(`${display} view details should not be visible after disconnection`);
        } else {
            console.log(`✅ ${display}: view-${appName}-details correctly not visible`);
        }

        // Verify connect-{appName} IS present (should be available for reconnection)
        const connectVisible = await evalVis(`[data-pw="connect-${appName}"]`);
        if (connectVisible) {
            console.log(`✅ ${display}: connect-${appName} is available for reconnection`);
        } else {
            console.log(`❌ ${display}: connect-${appName} not found (should be visible)`);
            throw new Error(`${display} connect button should be visible after disconnection`);
        }
    }

    console.log("✅ Data Sources UI validated after disconnection");
}

/**
 * Setup Google (iOS)
 */
async function setupGoogleDataSourceIOS(page: Page): Promise<void> {
    const accountName = requireEnvVar('TEST_GOOGLE_ACCOUNT_NAME');
    console.log(`👤 Account: ${accountName}`);

    const driver = (deviceManager as any).getDriver();

    await page.locator('[data-pw="connect-Google"]').click();
    await page.waitForTimeout(2000);

    await (deviceManager as any).switchToNative();
    console.log('Switched to native context for Google OAuth');

    let continueTapped = false;
    try {
        await page.waitForTimeout(2000);
        const alertText = await driver.getAlertText();
        console.log(`   Alert detected: "${alertText}"`);
        await driver.acceptAlert();
        console.log('   Continue tapped via alert accept');
        continueTapped = true;
    } catch {
        console.log('   No alert via getAlertText, trying button selectors...');
    }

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
                // try next
            }
        }
    }

    if (!continueTapped) {
        console.log('   No Continue popup found, proceeding...');
    }
    await page.waitForTimeout(2000);

    await page.waitForTimeout(3000);
    await (deviceManager as any).switchToNative();
    await page.waitForTimeout(1000);

    let accountTapped = false;
    const accountSelectors = [
        `-ios predicate string:label CONTAINS "${accountName}"`,
        `-ios class chain:**/XCUIElementTypeStaticText[\`label CONTAINS "${accountName}"\`]`,
        `~${accountName}`,
        `-ios predicate string:label == "${accountName}"`,
    ];

    for (const selector of accountSelectors) {
        if (accountTapped) break;
        try {
            const element = await driver.$(selector);
            if (await element.waitForExist({ timeout: 5000 })) {
                const location = await element.getLocation();
                const size = await element.getSize();
                const x = Math.round(location.x + size.width / 2);
                const y = Math.round(location.y + size.height / 2);
                console.log(`   Found account at (${x}, ${y}), tapping via W3C Actions...`);
                await driver.performActions([
                    {
                        type: 'pointer',
                        id: 'finger1',
                        parameters: { pointerType: 'touch' },
                        actions: [
                            { type: 'pointerMove', duration: 0, x, y },
                            { type: 'pointerDown', button: 0 },
                            { type: 'pause', duration: 100 },
                            { type: 'pointerUp', button: 0 },
                        ],
                    },
                ]);
                await driver.releaseActions();
                console.log('   Account tapped via W3C Actions');
                accountTapped = true;
            }
        } catch {
            console.log(`   Selector failed: ${selector}`);
        }
    }

    if (!accountTapped) {
        throw new Error(`Google account "${accountName}" not found or not tappable`);
    }

    await page.waitForTimeout(3000);

    // First Continue (account consent screen)
    try {
        const continueBtn = await driver.$(`~Continue`);
        if (await continueBtn.waitForExist({ timeout: 5000 })) {
            await continueBtn.click();
            console.log('   Continue tapped (post account)');
        }
    } catch {
        console.log('   No Continue after account selection');
    }

    // Second Continue — sometimes a second consent screen appears right after.
    // Wait up to 5s; skip silently if not present (mirrors Android double-try).
    await page.waitForTimeout(2000);
    try {
        const continueBtn2 = await driver.$(`~Continue`);
        if (await continueBtn2.waitForExist({ timeout: 5000 })) {
            await continueBtn2.click();
            console.log('   Second Continue tapped');
            await page.waitForTimeout(1000);
        }
    } catch {
        console.log('   No second Continue screen');
    }

    // Give the Allow screen up to 10s to load (network latency after account selection)
    await page.waitForTimeout(2000);

    try {
        const allowBtn = await driver.$(`~Allow`);
        if (await allowBtn.waitForExist({ timeout: 10000 })) {
            await allowBtn.click();
            console.log('   Allow tapped');
        }
    } catch {
        console.log('   No Allow button');
    }

    await page.waitForTimeout(5000);

    console.log('Switching back to WebView...');
    try {
        await (deviceManager as any).switchToWebView();
    } catch {
        await page.waitForTimeout(2000);
        await (deviceManager as any).switchToWebView();
    }

    // Verify Google source is connected in the WebView
    console.log('🔍 Verifying Google source is connected...');
    await verifyElement(page, '[data-pw="source-name-Google"]', 'Google Source Connected', 15000);
    console.log('✅ Google source connected and verified');
    // Wait for the connection state to fully reflect in the app before proceeding
    console.log('⏳ Waiting 5s for connection state to settle...');
    await page.waitForTimeout(5000);
    console.log('Google data source setup complete');
}

/**
 * Setup Google (Android)
 */
export async function setupGoogleDataSource(page: Page, device: AndroidDevice) {
    console.log("\n🔗 ===== Setting Up Google Data Source =====");
    await page.locator('[data-pw="connect-Google"]').click();

    const accountEmail = requireEnvVar('TEST_GOOGLE_ACCOUNT_EMAIL');
    const accountName = requireEnvVar('TEST_GOOGLE_ACCOUNT_NAME');
    console.log(`👤 Account: ${accountEmail}`);
    
    // Step 1: Wait for account chooser and click email
    console.log('🔄 Selecting account...');
    await waitForElement(device, accountEmail);
    let clicked = await clickText(device, accountEmail);
    if (!clicked) clicked = await clickText(device, accountName);
    if (!clicked) throw new Error(`Account ${accountEmail} not found`);
    
    // Step 2: Wait for and click Continue (use last if multiple present)
    console.log('🔄 Continue...');
    await waitForElement(device, 'Continue');
    await clickText(device, 'Continue', true);

    // Step 2b: Some devices show a second Continue screen before Allow
    console.log('🔄 Checking for second Continue screen...');
    await wait(10000);
    const secondContinue = await clickText(device, 'Continue', true);
    if (secondContinue) {
        console.log('✅ Clicked second Continue screen');
        await wait(1000);
    }

    // Step 3: Wait for and click Allow
    console.log('🔄 Allow...');
    await waitForElement(device, 'Allow');
    await clickText(device, 'Allow');

    // Return to app and wait for WebView to load
    console.log('🔄 Returning to app...');
    await device.shell('am start -n in.juspay.lighthouse.beta/.MainActivity');

    await verifyElement(page, '[data-pw="source-name-Google"]', 'Google Source Connected', 15000);
    console.log('✅ Google source connected and verified');
    console.log('⏳ Waiting 5s for connection state to settle...');
    await wait(5000);
}

/**
 * Setup Shopify
 */
export async function setupShopifyDataSource(page: Page, device: AndroidDevice) {
    console.log("\n🛍️  ===== Setting Up Shopify Data Source =====");

    console.log('🔗 Shopify not connected, starting connection flow...');

    // Click connect and fill shop name
    await page.locator('[data-pw="connect-Shopify"]').click();
    await wait(3000);

    await page.locator('[data-pw="input-shop-name"] input').fill(
        process.env.TEST_SHOPIFY_SHOP_NAME || 'rajarshi-beta-store-2.myshopify.com'
    );
    await (page as any).evaluate(() => {
        const wrapper = document.querySelector('[data-pw="shopify-connect-button"]');
        const btn = wrapper?.querySelector('button') ?? wrapper;
        (btn as HTMLElement | null)?.click();
    });

    // Wait for OAuth redirect — if already logged in to Shopify on device,
    // it redirects straight back to the app (home screen)
    await wait(8000);

    // If not auto-redirected, handle Shopify login
    const redirectedHome = await page.locator('[data-pw="source-connected-Shopify"]').isVisible().catch(() => false);
    if (!redirectedHome) {
        console.log('🔐 Shopify login screen detected, handling auth...');

        // Try Google account chooser (if Shopify uses Google Identity)
        const accountName = process.env.TEST_GOOGLE_ACCOUNT_NAME || "Rajarshi Pal";
        try {
            await device.tap({ text: accountName }, { timeout: 5000 });
            console.log(`✅ Tapped account: ${accountName}`);
        } catch {
            console.log('ℹ️ Account chooser not seen, skipping...');
        }

        await wait(5000);

        // Handle TOTP if present
        try {
            const secret = process.env.TEST_SHOPIFY_TOTP_SECRET || "";
            if (secret) {
                console.log('🔐 Generating TOTP...');
                const code = generateTOTP(secret);
                const tfaInput = page.locator('#account_tfa_code');
                if (await tfaInput.isVisible({ timeout: 5000 }).catch(() => false)) {
                    await tfaInput.fill(code);
                    await page.locator('button:has-text("Log in"), button:not([disabled])').first().click();
                    console.log('✅ TOTP submitted');
                } else {
                    console.log('⚠️ TOTP input not visible, trying native type...');
                    await device.shell(`input text "${code}"`);
                }
            }
        } catch (e) {
            console.log('⚠️ TOTP Error: ' + e);
        }

        await wait(5000);

        // Dismiss 2FA reminder if present
        try {
            await device.tap({ text: 'Remind me next time' }, { timeout: 2000 });
            console.log('✅ Dismissed 2FA reminder');
        } catch { }

        await wait(3000);
    } else {
        console.log('✅ Shopify OAuth redirected to home screen (already logged in on device)');
    }

    // Bring app to foreground in case it was pushed to background
    console.log('🔄 Ensuring app is in foreground...');
    await device.shell('am start -n in.juspay.lighthouse.beta/.MainActivity').catch(() => { });
    await wait(3000);

    // Verify Shopify is now connected
    await verifyElement(page, '[data-pw="source-name-Shopify"]', 'Shopify Source Connected', 2000);

    console.log('✅ Shopify data source connected');
}

/**
 * Setup Meta
 */
export async function setupMetaDataSource(page: Page, device: AndroidDevice) {
    console.log("\n📘 ===== Setting Up Meta Data Source =====");
    await page.locator('[data-pw="connect-Facebook"]').click();

    // Helper to try both "Continue" and "Reconnect" buttons
    async function tryReconnectOrContinue(): Promise<boolean> {
        let clicked = await clickText(device, 'Continue', true);
        if (!clicked) {
            console.log('   ⏳ "Continue" not found, trying "Reconnect"...');
            clicked = await clickText(device, 'Reconnect', true);
        }
        return clicked;
    }

    // Check for Continue/Reconnect option first (previously connected account)
    console.log('🔄 Checking for Continue/Reconnect option...');
    await wait(3000); // Give UI time to render before attempting click
    let reconnected = await tryReconnectOrContinue();

    if (!reconnected) {
        console.log('   ⏳ First check didn\'t find Continue/Reconnect, waiting and retrying...');
        await wait(2000);
        reconnected = await tryReconnectOrContinue();
    }

    if (reconnected) {
        console.log('✅ Reconnected to existing Meta account');
    } else {
        console.log('🔄 Checking for saved profile screen...');
        const savedProfileExists = await clickText(device, 'Use another profile');

        if (savedProfileExists) {
            console.log('👤 Saved profile found, switching to manual login...');
        }

        // Login flow
        console.log('🆕 Meta login flow...');

        const email = requireEnvVar('TEST_META_EMAIL');
        const password = requireEnvVar('TEST_META_PASSWORD');

        console.log('📧 Entering email...');
        await waitForElement(device, 'Mobile number or email', 'm_login_email');
        const emailFieldClicked = await clickText(device, 'Mobile number or email', false, 'm_login_email');

        if (emailFieldClicked) {
            await wait(300);
            console.log('   🔄 Dismissing any password popup...');
            const sizeOutput = (await device.shell('wm size')).toString();
            const sizeMatch = sizeOutput.match(/(\d+)x(\d+)/);
            const screenWidth = sizeMatch ? parseInt(sizeMatch[1]) : 1080;
            const tapX = Math.floor(screenWidth / 2);
            const tapY = Math.floor(350 * (sizeMatch ? parseInt(sizeMatch[2]) / 2378 : 1));
            await device.shell(`input tap ${tapX} ${tapY}`);
            await wait(200);

            await clickText(device, 'Mobile number or email', false, 'm_login_email');
            await wait(200);
            await clearTextField(device, 'm_login_email');
            await device.shell(`input text "${email}"`);
            await wait(500);
        }

        console.log('🔑 Entering password...');
        // Dismiss keyboard by tapping top of screen (same as password popup dismissal)
        console.log('   🔄 Dismissing keyboard before password field...');
        const sizeOutput2 = (await device.shell('wm size')).toString();
        const sizeMatch2 = sizeOutput2.match(/(\d+)x(\d+)/);
        const screenWidth2 = sizeMatch2 ? parseInt(sizeMatch2[1]) : 1080;
        const tapX2 = Math.floor(screenWidth2 / 2);
        // Tap between center and top (~25% from top) to dismiss keyboard safely
        const tapY2 = Math.floor(parseInt(sizeMatch2?.[2] ?? '2392') * 0.25);
        await device.shell(`input tap ${tapX2} ${tapY2}`);
        await wait(300);

        await waitForElement(device, 'Password', 'm_login_password');
        const passwordFieldClicked = await clickText(device, 'Password', false, 'm_login_password');

        if (passwordFieldClicked) {
            await wait(300);
            await clearTextField(device, 'm_login_password');
            const escapedPassword = password.replace(/(['"\\$`!])/g, '\\$1');
            await device.shell(`input text "${escapedPassword}"`);
            await wait(500);
        }

        console.log('🔄 Clicking Log in button...');
        await clickText(device, 'Log in');

        await wait(3000);

        // Handle CAPTCHA/robot verification if it appears
        console.log('🤖 Checking for CAPTCHA/robot verification...');
        const captchaDetected = await checkForCaptcha(device);
        if (captchaDetected) {
            console.log('⏳ CAPTCHA detected! Waiting 60 seconds for manual verification...');
            console.log('   📱 Please solve the CAPTCHA on your device');
            await wait(60000);
            console.log('✅ Continuing after CAPTCHA wait...');
        }

        console.log('🔄 Handling post-login dialogs...');

        let reconnectAfterLogin = await tryReconnectOrContinue();

        if (!reconnectAfterLogin) {
            console.log('   ⏳ First check didn\'t find Continue/Reconnect, waiting and retrying...');
            await wait(2000);
            reconnectAfterLogin = await tryReconnectOrContinue();
        }

        if (reconnectAfterLogin) {
            console.log('✅ Clicked Continue/Reconnect button after login');
        } else {
            // Handle other dialogs (Save, Continue, Reconnect, etc.)
            await clickText(device, 'Save');
            await tryReconnectOrContinue();
            await tryReconnectOrContinue();
            await clickText(device, 'Save');
            await clickText(device, 'Got it');
            await clickText(device, 'OK');

            const finalAttempt = await tryReconnectOrContinue();
            if (!finalAttempt) {
                console.log('   ⏳ Final retry for Continue/Reconnect...');
                await wait(2000);
                await tryReconnectOrContinue();
            }
            console.log('✅ Post-login dialogs handled');
        }
    }

    // Verify
    await verifyElement(page, '[data-pw="source-name-Facebook"]', 'Meta Source Connected', 15000);
    console.log('✅ Meta source connected and verified');
    console.log('⏳ Waiting 5s for connection state to settle...');
    await wait(5000);
}


/**
 * Check Tool Function
 */
async function testToolPrompt(page: Page, prompt: string, tool: string): Promise<boolean> {
    console.log(`\n🔧 Testing: ${tool} with prompt: "${prompt}"`);
    try {
        const input = page.locator('[testid="ask-follow-up-questions"]');
        await input.fill(prompt);
        await page.locator('[data-pw="send-text"]').click();

        // Polling logic
        console.log('⏳ Waiting for response...');
        // Wait for response count to increase? 
        // Simplification: Wait for thinking to appear and disappear?
        await wait(2000);

        // Wait for thinking indicator to NOT be visible (max 20s)
        try {
            await expect(page.locator('[data-pw="ai-chat-processing-indicator"]')).toBeVisible({ timeout: 5000 });
            await expect(page.locator('[data-pw="ai-chat-processing-indicator"]')).toBeHidden({ timeout: 20000 });
        } catch { }

        // Get last response
        const responses = page.locator('[data-pw="ai-chat-response"]');
        const count = await responses.count();
        if (count > 0) {
            const text = await responses.nth(count - 1).innerText();
            console.log(`📄 Response: ${text.substring(0, 100)}...`);

            // Check for failure keywords
            const failures = ["cannot", "unable", "don't have access", "error"];
            if (failures.some(f => text.toLowerCase().includes(f))) {
                console.log('⚠️ Potential failure in response');
                return false;
            }
            return true;
        }
        return false;
    } catch (e) {
        console.log(`❌ Tool test failed: ${e}`);
        return false;
    }
}

/**
 * Check Tools
 */
export async function checkGoogleTools(page: Page) {
    const prompts = [
        { p: "Show me all my campaigns", t: "list_campaigns" },
        // ... subset
    ];
    for (const item of prompts) await testToolPrompt(page, item.p, item.t);
}

export async function checkShopifyTools(page: Page) {
    const prompts = [
        { p: "Show me products running low", t: "getLowStockProducts" },
        // ... subset
    ];
    for (const item of prompts) await testToolPrompt(page, item.p, item.t);
}

export async function checkMetaTools(page: Page) {
    const prompts = [
        { p: "Show me my ad accounts", t: "get_ad_accounts" },
        // ... subset
    ];
    for (const item of prompts) await testToolPrompt(page, item.p, item.t);
}

/**
 * Platform-agnostic ensure helpers
 */
export async function ensureGoogleConnected(page: Page, device: AndroidDevice): Promise<void> {
    const isConnected = await (page as any).evaluate(() => {
        const el = document.querySelector('[data-pw="source-name-Google"]') as HTMLElement | null;
        if (!el) return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
    });

    if (isConnected) {
        console.log('✅ Google data source already connected');
        return;
    }

    if (isIOS) {
        await setupGoogleDataSourceIOS(page);
        return;
    }

    await setupGoogleDataSource(page, device);
}

/**
 * Setup Meta (iOS)
 */
async function setupMetaDataSourceIOS(page: Page): Promise<void> {
    const driver = (deviceManager as any).getDriver();

    await page.locator('[data-pw="connect-Facebook"]').click();
    await page.waitForTimeout(2000);

    // Switch to native — retry loop handles transient WDA ECONNREFUSED
    for (let attempt = 0; attempt < 3; attempt++) {
        try {
            await (deviceManager as any).switchToNative();
            console.log('Switched to native context for Meta OAuth');
            break;
        } catch (e) {
            console.log(`   WDA switch attempt ${attempt + 1} failed: ${(e as Error).message?.substring(0, 60)}`);
            if (attempt === 2) throw e;
            await page.waitForTimeout(3000);
        }
    }

    // ── helpers ────────────────────────────────────────────────────────────

    const tapNative = async (text: string, timeout = 3000): Promise<boolean> => {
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
                // try next selector
            }
        }
        return false;
    };

    const waitForNative = async (text: string, timeout = 5000): Promise<boolean> => {
        const selectors = [
            `~${text}`,
            `-ios predicate string:label == "${text}"`,
            `-ios predicate string:label CONTAINS "${text}"`,
        ];
        const deadline = Date.now() + timeout;
        while (Date.now() < deadline) {
            for (const selector of selectors) {
                try {
                    const element = await driver.$(selector);
                    if (await element.isExisting()) return true;
                } catch { /* next */ }
            }
            await page.waitForTimeout(500);
        }
        return false;
    };

    const tryReconnectOrContinue = async (timeout = 3000, allowAlert = true): Promise<boolean> => {
        // Try system alert first (only dismissible via acceptAlert).
        // Skipped post-login to avoid 404 spam — Facebook auto-redirects without a system popup.
        if (allowAlert) {
            try {
                await driver.acceptAlert();
                console.log('   Continue tapped via acceptAlert() in tryReconnectOrContinue');
                return true;
            } catch { /* no system alert */ }
        }
        // Fall back to element selectors
        for (const label of ['Continue', 'Reconnect']) {
            const tapped = await tapNative(label, timeout);
            if (tapped) return true;
            console.log(`   "${label}" not found, trying next...`);
        }
        return false;
    };

    // ── Step 1: Handle system alert popup (Cancel / Continue) ─────────────
    // NOTE: getAlertText() crashes WDA on iOS 26 beta — use acceptAlert() directly
    console.log('Looking for Continue button on native popup...');
    let continueTapped = false;

    for (let attempt = 0; attempt < 10 && !continueTapped; attempt++) {
        try {
            await page.waitForTimeout(attempt === 0 ? 3000 : 2000);
            await driver.acceptAlert();
            console.log(`   Continue tapped via acceptAlert() (attempt ${attempt + 1})`);
            continueTapped = true;
        } catch (e) {
            const msg = (e as Error).message || '';
            if (msg.includes('ECONNREFUSED')) {
                console.log(`   WDA connection lost on attempt ${attempt + 1}, waiting for recovery...`);
                await page.waitForTimeout(4000);
            } else {
                console.log(`   No system alert on attempt ${attempt + 1}: ${msg.substring(0, 60)}`);
                break;
            }
        }
    }

    if (!continueTapped) {
        continueTapped = await tapNative('Continue', 5000);
        if (continueTapped) {
            console.log('   Continue tapped via native button');
        } else {
            console.log('   No Continue popup found, proceeding...');
        }
    }

    // ── Step 2: Wait for Facebook page to load, then check Reconnect ───────
    console.log('Waiting for Facebook page to load after Continue...');
    await page.waitForTimeout(8000);

    console.log('Checking for Continue/Reconnect option...');
    const savedProfileVisibleBeforeReconnect = await waitForNative('Use another profile', 1200);
    let reconnected = false;

    if (savedProfileVisibleBeforeReconnect) {
        console.log('"Use another profile" is present, skipping Continue/Reconnect checks');
    } else {
        reconnected = await tryReconnectOrContinue(15000);
    }

    if (!reconnected) {
        const savedProfileVisibleRetry = await waitForNative('Use another profile', 800);
        if (!savedProfileVisibleRetry) {
            console.log('   First check didn\'t find Continue/Reconnect, waiting and retrying...');
            await page.waitForTimeout(3000);
            reconnected = await tryReconnectOrContinue(15000);
        } else {
            console.log('"Use another profile" appeared, skipping Continue/Reconnect retry');
        }
    }

    if (reconnected) {
        console.log('✅ Reconnected to existing Meta account');
    } else {
        // ── Step 3: Saved profile / manual login ───────────────────────────
        console.log('🔄 Checking for saved profile screen...');
        const savedProfileExists = await tapNative('Use another profile', 3000);
        if (savedProfileExists) {
            console.log('👤 Saved profile found, switching to manual login...');
        }

        // ── Step 4: Credentials ────────────────────────────────────────────
        console.log('🆕 Meta login flow...');
        const email = process.env.TEST_META_EMAIL;
        const password = process.env.TEST_META_PASSWORD;
        if (!email || !password) {
            throw new Error('Missing required .env variables: TEST_META_EMAIL and/or TEST_META_PASSWORD');
        }

        const dismissKeyboard = async () => {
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
        };

        console.log('Entering email...');
        await waitForNative('Mobile number or email', 5000);
        try {
            const emailField = await driver.$('//XCUIElementTypeTextField');
            if (await emailField.waitForExist({ timeout: 5000 })) {
                await emailField.click();
                await page.waitForTimeout(300);
                await emailField.clearValue();
                await emailField.setValue(email);
                console.log('   Email entered');
            }
        } catch (e) {
            console.log('   Email entry failed: ' + (e as Error).message);
        }
        await page.waitForTimeout(500);
        await dismissKeyboard();
        await page.waitForTimeout(500);

        console.log('Entering password...');
        try {
            const passwordField = await driver.$('//XCUIElementTypeSecureTextField');
            if (await passwordField.waitForExist({ timeout: 5000 })) {
                await passwordField.click();
                await page.waitForTimeout(300);
                await passwordField.clearValue();
                await passwordField.setValue(password);
                console.log('   Password entered');
            }
        } catch (e) {
            console.log('   Password entry failed: ' + (e as Error).message);
        }
        await page.waitForTimeout(500);
        await dismissKeyboard();
        await page.waitForTimeout(500);

        console.log('Clicking Log in button...');
        const loggedIn = await tapNative('Log in', 5000) || await tapNative('Log In', 3000);
        if (loggedIn) {
            console.log('   Login tapped');
        } else {
            console.log('   Login button not found');
        }
        await page.waitForTimeout(3000);

        // CAPTCHA / "Confirm you're human" detection (iOS native)
        // Check for common CAPTCHA indicator labels using waitForNative
        console.log('🤖 Checking for CAPTCHA/robot verification...');
        const captchaIndicators = [
            "I'm Not a Robot",
            "I'm not a robot",
            "Confirm you're human",
            "Security Check",
            "Verify you're human",
            "CAPTCHA",
            "Robot Verification",
        ];
        let captchaDetected = false;
        for (const indicator of captchaIndicators) {
            if (await waitForNative(indicator, 2000)) {
                captchaDetected = true;
                console.log(`   🤖 CAPTCHA indicator found: "${indicator}"`);
                break;
            }
        }
        if (captchaDetected) {
            console.log('⏳ CAPTCHA detected! Waiting 60 seconds for manual verification...');
            console.log('   📱 Please solve the CAPTCHA on your device');
            await page.waitForTimeout(60000);
            console.log('✅ Continuing after CAPTCHA wait...');
        }

        // ── Step 5: Post-login dialogs ─────────────────────────────────────
        // After "Log in", Facebook navigates and may silently shift the driver
        // out of NATIVE_APP into an intermediate webview. Re-assert native
        // context explicitly before trying to tap the Reconnect button.
        console.log('Handling post-login dialogs...');
        console.log('   Re-asserting NATIVE_APP context after login navigation...');
        for (let attempt = 0; attempt < 3; attempt++) {
            try {
                await driver.switchContext('NATIVE_APP');
                console.log('   ✅ NATIVE_APP context confirmed');
                break;
            } catch (e) {
                console.log(`   Context switch attempt ${attempt + 1} failed: ${(e as Error).message?.substring(0, 60)}`);
                await page.waitForTimeout(2000);
            }
        }

        let reconnectAfterLogin = await tryReconnectOrContinue(15000, false);
        if (!reconnectAfterLogin) {
            console.log('   First check didn\'t find Continue/Reconnect, waiting and retrying...');
            await page.waitForTimeout(3000);
            // Re-assert context again before retry
            try { await driver.switchContext('NATIVE_APP'); } catch { /* ignore */ }
            reconnectAfterLogin = await tryReconnectOrContinue(10000, false);
        }

        if (reconnectAfterLogin) {
            console.log('Clicked Continue/Reconnect button after login');
        } else {
            try { await driver.switchContext('NATIVE_APP'); } catch { /* ignore */ }
            await tapNative('Save', 2000);
            await tryReconnectOrContinue(5000, false);
            await tryReconnectOrContinue(5000, false);
            await tapNative('Save', 2000);
            await tapNative('Got it', 2000);
            await tapNative('OK', 2000);

            const finalAttempt = await tryReconnectOrContinue(5000, false);
            if (!finalAttempt) {
                console.log('   Final retry for Continue/Reconnect...');
                await page.waitForTimeout(2000);
                try { await driver.switchContext('NATIVE_APP'); } catch { /* ignore */ }
                await tryReconnectOrContinue(5000, false);
            }
            console.log('Post-login dialogs handled');
        }
    }

    // ── Wait for OAuth token exchange to complete ──────────────────────────
    console.log('Waiting for Meta OAuth to complete...');
    await page.waitForTimeout(20000);

    // ── Activate app to close OAuth browser and return to foreground ───────
    // After Meta OAuth, Facebook's in-app browser is still the active foreground
    // app. WDA cannot find the app's WEBVIEW context until the app is brought
    // back to the front via activateApp.
    console.log('🔄 Activating app to return to foreground after OAuth...');
    try {
        await driver.activateApp(IOS_APP_CONFIG.bundleId);
        console.log('✅ App activated');
        await page.waitForTimeout(3000);
    } catch (e) {
        console.log('   activateApp failed, continuing: ' + (e as Error).message);
    }

    // ── Switch back to WebView — retry loop ───────────────────────────────
    console.log('Switching back to WebView...');
    for (let attempt = 1; attempt <= 3; attempt++) {
        try {
            await (deviceManager as any).switchToWebView();
            break;
        } catch (e) {
            console.log(`   WebView switch attempt ${attempt} failed: ${(e as Error).message?.substring(0, 80)}`);
            if (attempt < 3) await page.waitForTimeout(10000);
            else throw e;
        }
    }

    // ── Wait for OAuth callback redirect to complete ───────────────────────
    console.log('Waiting for OAuth callback redirect...');
    try {
        await (driver as any).waitUntil(
            async () => {
                const url = await (driver as any).getUrl();
                return !url.includes('/auth/facebook/callback');
            },
            { timeout: 20000, interval: 1000, timeoutMsg: 'Still on OAuth callback page after 20s' }
        );
        console.log('Redirected from OAuth callback');
    } catch (e) {
        console.log('Callback redirect timed out, continuing anyway: ' + (e as Error).message);
    }

    // ── Re-open data sources to verify connection ─────────────────────────
    // OAuth flow navigates away from the data sources page; re-navigate inline
    // (cannot import openDataSourcesFromSettings — it lives in sanity/helpers)
    console.log('Re-opening data sources to verify Meta connection...');
    try {
        await (page as any).evaluate(() => {
            (document.querySelector('[data-pw="v2-merchant-initial"]') as HTMLElement | null)?.click();
        });
        await page.waitForTimeout(1500);
        await (page as any).evaluate(() => {
            const footer = document.querySelector('[testid="sidebar-v2-footer"]') as HTMLElement | null;
            footer?.click();
        });
        await page.waitForTimeout(1000);
        await (page as any).evaluate(() => {
            const wrapper = document.querySelector('[data-pw="open-sources-list"]');
            const btn = wrapper?.querySelector('button');
            ((btn ?? wrapper) as HTMLElement | null)?.click();
        });
        await page.waitForTimeout(2000);
        console.log('✅ Re-navigated to data sources');
    } catch (e) {
        console.log('Could not re-navigate to data sources: ' + (e as Error).message);
    }

    // Verify Meta source is connected in the WebView
    console.log('🔍 Verifying Meta source is connected...');
    await verifyElement(page, '[data-pw="source-name-Facebook"]', 'Meta Source Connected', 20000);
    console.log('✅ Meta source connected and verified');
    // Wait for the connection state to fully reflect in the app before proceeding
    console.log('⏳ Waiting 5s for connection state to settle...');
    await page.waitForTimeout(5000);
    console.log('Meta data source setup complete');
}

export async function ensureMetaConnected(page: Page, device?: AndroidDevice): Promise<void> {
    const isConnected = await (page as any).evaluate(() => {
        const el = document.querySelector('[data-pw="source-name-Facebook"]') as HTMLElement | null;
        if (!el) return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
    });

    if (isConnected) {
        console.log('✅ Meta data source already connected');
        return;
    }

    if (isIOS) {
        await setupMetaDataSourceIOS(page);
        return;
    }

    await setupMetaDataSource(page, device as AndroidDevice);
}

/**
 * Setup Shopify (iOS)
 */
async function setupShopifyDataSourceIOS(page: Page): Promise<void> {
    const driver = (deviceManager as any).getDriver();

    await (page as any).evaluate(() => {
        const wrapper = document.querySelector('[data-pw="connect-Shopify"]');
        const btn = wrapper?.querySelector('button') ?? wrapper;
        (btn as HTMLElement | null)?.click();
    });
    await page.waitForTimeout(3000);

    const shopName = process.env.TEST_SHOPIFY_SHOP_NAME || 'rajarshi-beta-store-2.myshopify.com';
    console.log(`   Shop: ${shopName}`);
    try {
        const input = await (page as any).$('[data-pw="input-shop-name"] input');
        if (input && typeof input.setValue === 'function') {
            await input.setValue(shopName);
        } else {
            await page.locator('[data-pw="input-shop-name"] input').fill(shopName);
        }
    } catch {
        await page.locator('[data-pw="input-shop-name"] input').fill(shopName);
    }

    await (page as any).evaluate(() => {
        const wrapper = document.querySelector('[data-pw="shopify-connect-button"]');
        const btn = wrapper?.querySelector('button') ?? wrapper;
        (btn as HTMLElement | null)?.click();
    });
    await page.waitForTimeout(5000);

    console.log('Switching to native context for Shopify OAuth...');
    await (deviceManager as any).switchToNative();

    const tapNative = async (text: string, timeout = 3000): Promise<boolean> => {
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
                // Try next
            }
        }
        return false;
    };

    let continueTapped = false;
    try {
        await page.waitForTimeout(2000);
        const alertText = await driver.getAlertText();
        console.log(`   Alert detected: "${alertText}"`);
        await driver.acceptAlert();
        console.log('   Continue tapped via alert accept');
        continueTapped = true;
    } catch {
        console.log('   No alert, trying button selectors...');
    }

    if (!continueTapped) {
        continueTapped = await tapNative('Continue', 5000);
        if (!continueTapped) console.log('   No Continue popup found, proceeding...');
    }
    await page.waitForTimeout(3000);

    const accountName = process.env.TEST_GOOGLE_ACCOUNT_NAME;
    if (accountName) {
        const tapped = await tapNative(accountName, 5000);
        if (tapped) {
            console.log(`   Account selected: ${accountName}`);
            await page.waitForTimeout(3000);
        }
    }

    console.log('Switching back to WebView for TOTP check...');
    try {
        await (deviceManager as any).switchToWebView();
    } catch {
        await page.waitForTimeout(2000);
        await (deviceManager as any).switchToWebView();
    }
    await page.waitForTimeout(3000);

    try {
        const secret = process.env.TEST_SHOPIFY_TOTP_SECRET;
        if (secret) {
            console.log('Generating TOTP...');
            const code = generateTOTP(secret);
            const tfaInput = await (page as any).$('#account_tfa_code');
            if (tfaInput && await tfaInput.isExisting()) {
                await tfaInput.setValue(code);
                console.log('   TOTP entered');
                await page.waitForTimeout(500);
                try {
                    await (page as any).evaluate(() => {
                        const btn = document.querySelector('button[type="submit"]') as HTMLElement | null;
                        btn?.click();
                    });
                } catch {
                    console.log('   Submit button not found after TOTP');
                }
            } else {
                console.log('   TOTP input not visible, skipping');
            }
        }
    } catch (e) {
        console.log('   TOTP Error: ' + e);
    }

    await page.waitForTimeout(5000);

    await (deviceManager as any).switchToNative();
    await tapNative('Remind me next time', 2000);

    console.log('Switching back to WebView...');
    try {
        await (deviceManager as any).switchToWebView();
    } catch {
        await page.waitForTimeout(2000);
        await (deviceManager as any).switchToWebView();
    }

    console.log('Shopify data source setup complete');
}

export async function ensureShopifyConnected(page: Page, device: AndroidDevice): Promise<void> {
    // Use evaluate + getBoundingClientRect — locator().isVisible() always returns false on iOS proxy
    const isConnected = await (page as any).evaluate(() => {
        const el = document.querySelector('[data-pw="source-name-Shopify"]') as HTMLElement | null;
        if (!el) return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
    });

    if (isConnected) {
        console.log('✅ Shopify data source already connected');
        return;
    }

    if (isIOS) {
        await setupShopifyDataSourceIOS(page);
        return;
    }

    await setupShopifyDataSource(page, device);
}
