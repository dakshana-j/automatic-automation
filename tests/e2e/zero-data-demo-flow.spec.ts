/**
 * Zero Data + Demo Mode Flow Test
 *
 * Tests the complete flow for demo mode and zero data states:
 * 1. Verify demo data is present when logged out
 * 2. Login with phone number and OTP (bypass enabled)
 * 3. Verify NoDataView appears on home screen (no connected sources)
 * 4. Navigate to settings and toggle demo mode ON
 * 5. Verify demo data (Acme) is displayed
 * 6. Toggle demo mode OFF and verify NoDataView returns
 */

import { test, Page, expect } from "@playwright/test";
import {
  deviceManager,
  getCurrentAppInfo,
  isFreshInstallEnabled,
} from "../utils/driver/device-manager";
import { runLoginFlow } from "../utils/playwright-helpers/login-screen";
import { validateDemoModeUI } from "../sanity/helpers/demo-mode-helpers";
import {
  toggleDemoMode,
  validateAcmeStoreDashboardCards,
} from "../sanity/helpers/acme-store-validation-helpers";

// Fixed phone number for testing (bypass enabled in local repo)
const TEST_NEW_USER_PHONE_NUMBER = process.env.TEST_NEW_USER_PHONE_NUMBER;

// Default OTP for bypass (configure in env or use default)
const DEFAULT_OTP = process.env.TEST_OTP;

test.describe("Zero Data + Demo Mode Flow", () => {
  let device: any;
  let page: Page;
  const appInfo = getCurrentAppInfo();
  const phoneNumber = TEST_NEW_USER_PHONE_NUMBER;

  test.beforeAll(async () => {
    console.log(`🚀 Starting Zero Data + Demo Mode Flow Test`);
    console.log(`📱 App: ${appInfo.name}`);
    console.log(`📞 Phone Number: ${phoneNumber}`);
    console.log(`🔄 Fresh Install: ${isFreshInstallEnabled()}`);

    device = await deviceManager.connect();
    await deviceManager.launchApp(isFreshInstallEnabled(),
    );
  });

  test.afterAll(async () => {
    await deviceManager.close();
    console.log("✅ Test cleanup complete");
  });

  test("Demo data → Login → NoDataView → Demo toggle flow", async () => {
    console.log(`\n🎬 ================================`);
    console.log(`🎬 ZERO DATA + DEMO MODE FLOW`);
    console.log(`🎬 ================================\n`);

    // ===== STEP 1: Handle Initial Setup =====
    await deviceManager.wait(5000);

    // Handle notification popup if present
    console.log("🔔 Checking for notification permission popup...");
    await deviceManager.handleNotificationPermission();

    // Get WebView page
    console.log("\n🔄 Getting WebView page...");
    page = await deviceManager.getWebViewPage();
    if (!page) {
      throw new Error("Failed to get WebView page");
    }
    console.log("✅ WebView page acquired");
    await deviceManager.wait(3000);

    // ===== STEP 2: Verify Demo Data When Logged Out =====
    console.log(
      "\n🎬 ===== Step 1: Verifying Demo Data (Logged Out State) =====",
    );

    // Validate demo mode UI using helper function
    await validateDemoModeUI(page);
    console.log("✅ Demo mode UI validated (logged out state)");

    // ===== STEP 3: Navigate to Login and Perform Login =====
    console.log("\n🎬 ===== Step 2: Performing Login Flow =====");

    console.log("🔼 Clicking Get Started to go to login...");
    try {
      const getStartedBtn = page.getByText("Get started", { exact: false });
      if (await getStartedBtn.isVisible({ timeout: 5000 })) {
        await getStartedBtn.click();
        console.log("✅ Get Started button clicked");
        await deviceManager.wait(2000);
      }
    } catch {
      console.log(
        "ℹ️ Get Started button not found - may already be on login page",
      );
    }
    await page.locator('[data-pw="login-button"]').nth(1).click();
    console.log("✅ Login button clicked");
    await runLoginFlow(page, device, phoneNumber, DEFAULT_OTP);
    console.log("✅ Login completed successfully");

    await deviceManager.wait(3000);

    // ===== STEP 4: Verify NoDataView on Home Screen =====
    console.log(
      "\n🎬 ===== Step 3: Verifying NoDataView (After Login, No Sources) =====",
    );

    // Check for main container
    console.log("📦 Checking for main-container with NoDataView...");
    const mainContainer = page.locator(".main-container");
    await expect(mainContainer).toBeVisible({ timeout: 10000 });
    console.log("✅ Main container visible");

    // Check for no-data image
    console.log("🖼️ Checking for no-data image...");
    const noDataImage = page.locator('[testid="img-no-data"]');
    await expect(noDataImage).toBeVisible({ timeout: 5000 });
    console.log("✅ No-data image visible");

    // Check for heading
    console.log("📝 Checking for no-data heading...");
    const noDataHeading = page.locator('[testid="no-data-view-heading"]');
    await expect(noDataHeading).toBeVisible({ timeout: 5000 });
    const headingText = await noDataHeading.textContent();
    console.log(`✅ No-data heading visible: "${headingText}"`);

    // Check for description
    console.log("📄 Checking for no-data description...");
    const noDataDescription = page.locator(
      '[testid="no-data-view-description"]',
    );
    await expect(noDataDescription).toBeVisible({ timeout: 5000 });
    const descriptionText = await noDataDescription.textContent();
    console.log(`✅ No-data description visible: "${descriptionText}"`);

    console.log(
      "\n✅ NoDataView verified - user has no connected data sources",
    );

    // ===== STEP 5: Navigate to Settings =====
    console.log("\n🎬 ===== Step 4: Navigating to Settings =====");

    // Open sidebar by clicking merchant initial
    console.log("📂 Opening sidebar...");
    const merchantInitial = page.locator('[data-pw="v2-merchant-initial"]');
    await expect(merchantInitial).toBeVisible({ timeout: 10000 });
    await merchantInitial.click();
    await page.waitForTimeout(2000);
    console.log("✅ Sidebar opened");

    // Click settings button
    console.log("⚙️ Opening settings...");
    const settingsButton = page.locator('[testid="sidebar-v2-footer"]');
    await expect(settingsButton).toBeVisible({ timeout: 5000 });
    await settingsButton.click();
    await page.waitForTimeout(2000);
    console.log("✅ Settings page opened");

    // ===== STEP 6: Toggle Demo Mode ON and Verify Demo Data =====
    console.log("\n🎬 ===== Step 5: Toggling Demo Mode ON =====");

    // Use helper function to toggle demo mode
    await toggleDemoMode(page, device, true);
    console.log("✅ Demo mode enabled");

    // Navigate back to home screen to verify demo data
    console.log("\n🏠 Navigating back to home screen to verify demo data...");
    const settingsBack = page.locator('[data-pw="settings-back-button"]');
    await settingsBack.click();
    await page.waitForTimeout(1000);

    // Validate Acme demo data using helper function
    console.log("\n🎭 Validating demo mode is active...");
    await page.waitForTimeout(3000);

    // Verify NoDataView is hidden (demo data should be showing)
    const noDataViewHidden = await noDataHeading.isVisible().catch(() => false);
    if (!noDataViewHidden) {
      console.log("✅ NoDataView hidden - demo mode is active");

      await validateAcmeStoreDashboardCards(page);
      console.log("✅ Demo data UI elements present");
    } else {
      throw new Error("❌ NoDataView still visible - demo mode not working");
    }

    // ===== STEP 7: Toggle Demo Mode OFF and Verify NoDataView Returns =====
    console.log("\n🎬 ===== Step 6: Toggling Demo Mode OFF =====");

    // Go back to settings
    console.log("📂 Opening sidebar and settings again...");
    await merchantInitial.click();
    await page.waitForTimeout(1000);
    await settingsButton.click();
    await page.waitForTimeout(2000);

    // Use helper function to toggle demo mode off
    await toggleDemoMode(page, device, false);
    console.log("✅ Demo mode disabled");

    // Go back to home screen
    console.log("\n🏠 Navigating back to home screen...");
    await settingsBack.click();
    await page.waitForTimeout(1000);

    // Verify NoDataView is back
    console.log(
      "\n📦 Verifying NoDataView is back after disabling demo mode...",
    );
    await page.waitForTimeout(2000);
    await expect(noDataHeading).toBeVisible({ timeout: 5000 });
    console.log("✅ NoDataView visible again - demo mode disabled correctly!");

    console.log("\n🎉 ================================");
    console.log("🎉 ALL TEST STEPS COMPLETED SUCCESSFULLY");
    console.log("🎉 ================================\n");
    console.log("✅ Step 1: Demo data when logged out - PASSED");
    console.log("✅ Step 2: Login with phone number - PASSED");
    console.log("✅ Step 3: NoDataView verification - PASSED");
    console.log("✅ Step 4: Navigate to settings - PASSED");
    console.log("✅ Step 5: Demo mode toggle ON + verify demo data - PASSED");
    console.log("✅ Step 6: Demo mode toggle OFF + verify NoDataView - PASSED");
  });
});
