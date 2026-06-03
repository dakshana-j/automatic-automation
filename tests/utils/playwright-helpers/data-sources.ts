
import { AndroidDevice, Page, expect } from '@playwright/test';
import { verifyElement, wait } from '../element-helpers';
import { TOTP } from 'otpauth';
import { checkForCaptcha, clearTextField, clickText, waitForElement } from '../find-text-cct-helper';
import { requireEnvVar } from '../env-validation';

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

    // Check count
    let count = 0;
    try {
        const countEl = page.locator('[data-pw="source-count"]');
        await countEl.waitFor({ timeout: 5000 });
        const text = await countEl.innerText();
        const match = text.match(/(\d+)\s+sources/i);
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

    console.log(`🔍 Found ${count-1} connected source(s) to delete`);

    // Wait to ensure list is open
    await page.locator('[data-pw="open-sources-list"]').click();
    await wait(1000);
    
    for (let i = 0; i < count-1; i++) {
        await wait(1000);
        let deleted = false;

        // Check and delete Shopify first (different flow)
        const shopifyDetails = page.locator('[data-pw="view-Shopify-details"]');
        if (await shopifyDetails.isVisible().catch(() => false)) {
            console.log('🗑️  Deleting Shopify...');
            await shopifyDetails.click();
            await wait(2000);
            // Shopify has a different flow: manage stores -> remove each store
            await page.locator('[data-pw="manage-shopify-stores-button"]').click();
            await wait(2000);

            // Count how many stores are connected and delete them all in a loop
            // Remove buttons use data-pw="manage-shopify-remove-{storeUrl}"
            const removeButton = page.locator('[data-pw^="manage-shopify-remove-"]');
            const storeCount = await removeButton.count();
            console.log(`   🛍️  Found ${storeCount} Shopify store(s) to remove`);

            for (let s = 0; s < storeCount; s++) {
                // Always click the first remaining remove button (list shifts after each removal)
                console.log(`   🗑️  Removing Shopify store ${s + 1}/${storeCount}...`);
                await removeButton.first().click();
                await wait(2000);
                await page.locator('[testid="remove-source"]').click();
                await wait(2000);
                console.log(`   ✅ Shopify store ${s + 1} removed`);
            }

            console.log('✅ All Shopify stores deleted');
            deleted = true;
        }

        // Check and delete Google/Facebook (standard flow)
        if (!deleted) {
            const sourceTypes = ['Google', 'Facebook'];
            for (const type of sourceTypes) {
                if (deleted) break;
                const deleteIcon = page.locator(`[data-pw="view-${type}-details"]`);
                console.log(`Checking for ${type} source...`);
                
                if (await deleteIcon.isVisible().catch(() => false)) {
                    console.log(`🗑️  Deleting ${type}...`);
                    await deleteIcon.click();
                    await wait(2000);
                    // Confirm deletion
                    await page.locator('[data-pw="disconnect-button"]').click();
                    await wait(2000);
                    await page.locator('[testid="remove-source"]').click();
                    await wait(2000);
                    console.log(`✅ ${type} deleted`);
                    deleted = true;
                }
            }
        }
    }

    // Navigate back from data sources
    try {
        await page.locator('[testid="data-source-back-button"]').click();
        await wait(500);
    } catch {}
    
    // Validate that all sources are deleted (count should be 0)
    console.log('🔍 Validating all sources deleted...');
    try {
        const countEl = page.locator('[data-pw="source-count"]');
        await countEl.waitFor({ timeout: 5000 });
        const text = await countEl.innerText();
        const match = text.match(/(\d+)\s+sources?/i);
        const remainingCount = parseInt(match[1], 10);
        
        if (remainingCount === 1) {
            console.log('✅ Validation passed: 0 data sources remaining');
        } else {
            throw new Error(`⚠️ Validation warning: ${remainingCount - 1} source(s) still remaining`);
        }
    } catch {
        throw new Error('No source count element found');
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

    // Wait for UI to stabilize after disconnection
    await wait(2000);

    // Validate that all sources are deleted (count should be 0)
    console.log('🔍 Validating all sources deleted...');
    try {
        const countEl = page.locator('[data-pw="source-count"]');
        await countEl.waitFor({ timeout: 5000 });
        const text = await countEl.innerText();
        const match = text.match(/(\d+)\s+sources?/i);
        const remainingCount = parseInt(match[1], 10);
        
        if (remainingCount === 1) {
            console.log('✅ Validation passed: 0 data sources');
        } else {
            throw new Error(`⚠️ Validation warning: ${remainingCount - 1} source(s) still remaining`);
        }
    } catch {
        throw new Error('No source count element found');
    }

    // Wait to ensure list is open
    await page.locator('[data-pw="open-sources-list"]').click();
    await wait(1000);

    // Verify disconnection state for each data source
    console.log('🔍 Verifying data source disconnection state...');
    const sourceOptions = ['Google', 'Shopify', 'Facebook'];
    for (const source of sourceOptions) {
        console.log(`\n📌 Checking ${source}...`);

        // Verify source-name-{source} is NOT present (should not exist after disconnection)
        const sourceNameEl = page.locator(`[data-pw="source-name-${source}"]`);
        const sourceNameVisible = await sourceNameEl.isVisible().catch(() => false);
        if (sourceNameVisible) {
            console.log(`❌ ${source}: source-name-${source} is still visible (should be hidden)`);
            throw new Error(`${source} source name should not be visible after disconnection`);
        } else {
            console.log(`✅ ${source}: source-name-${source} correctly not visible`);
        }

        // Verify view-{source}-details is NOT present (should not exist after disconnection)
        const viewDetailsEl = page.locator(`[data-pw="view-${source}-details"]`);
        const viewDetailsVisible = await viewDetailsEl.isVisible().catch(() => false);
        if (viewDetailsVisible) {
            console.log(`❌ ${source}: view-${source}-details is still visible (should be hidden)`);
            throw new Error(`${source} view details should not be visible after disconnection`);
        } else {
            console.log(`✅ ${source}: view-${source}-details correctly not visible`);
        }

        // Verify connect-{source} IS present (should be available for reconnection)
        const connectEl = page.locator(`[data-pw="connect-${source}"]`);
        const connectVisible = await connectEl.isVisible().catch(() => false);
        if (connectVisible) {
            console.log(`✅ ${source}: connect-${source} is available for reconnection`);
        } else {
            console.log(`❌ ${source}: connect-${source} not found (should be visible)`);
            throw new Error(`${source} connect button should be visible after disconnection`);
        }
    }

    console.log("✅ Data Sources UI validated after disconnection");
}

/**
 * Setup Google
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
    await wait(2000);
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
    await page.locator('[data-pw="shopify-connect-button"]').click();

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
