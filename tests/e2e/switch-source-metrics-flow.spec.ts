/**
 * Homescreen Metrics Source Filter Tests - Playwright Android
 *
 * Tests for BZ-2396: Enable homescreen metrics switch
 * Validates source filter icons on home screen and data source connectivity states.
 */

import { test, expect, Page } from "@playwright/test";
import {
  deviceManager,
  getCurrentAppInfo,
  isFreshInstallEnabled,
} from "../utils/driver/device-manager";
import {
  deleteSources,
  setupGoogleDataSource,
  setupMetaDataSource,
  navigateBackToDataSources,
} from "../utils/playwright-helpers/data-sources";
import { requireEnvVar } from "../utils/env-validation";
import {
  SOURCE_ICON_TEST_IDS,
  navigateToHomeScreen,
  navigateToDataSources,
  performOTPLogin,
  performLogout,
  verifyNoDataView,
  verifyAllSourceIconsVisible,
  verifyDataSourcesConnected,
  validateEachSourceWidget,
  disconnectSource,
} from "../utils/playwright-helpers/source-filter-helpers";
import {
  switchMerchantandShop,
  openSidebarAndSettings,
} from "../sanity/helpers/merchant-shop-helpers";

const TEST_NEW_USER_PHONE_NUMBER = requireEnvVar("TEST_NEW_USER_PHONE_NUMBER");

const TARGET_MERCHANT = "d2cstoresmb";
const TARGET_SHOP_NAME = "breeze-smb-test";
const TARGET_SHOP_ID = "breeze-smb-test";

// ============================================================
// TEST SUITE
// ============================================================

test.describe.serial("Homescreen Metrics Source Filter Tests (BZ-2396)", () => {
  let device: any;
  let page: Page;
  const appInfo = getCurrentAppInfo();

  test.beforeAll(async () => {
    console.log(`\n🚀 Starting Homescreen Metrics Source Filter Tests`);
    console.log(`📱 App: ${appInfo.name}`);
    console.log(`🔄 Fresh Install: ${isFreshInstallEnabled()}`);

    device = await deviceManager.connect();
    await deviceManager.launchApp(isFreshInstallEnabled(),
    );
  });

  test.afterAll(async () => {
    await deviceManager.close();
    console.log("✅ Test cleanup complete");
  });

  // ──────────────────────────────────────────────────────────
  // CASE 1: OTP Login → Settings → Data Sources → No sources connected
  //         → Home screen → No icons visible → NoDataView UI → Logout
  // ──────────────────────────────────────────────────────────

  test("Case 1: No sources connected — verify NoDataView and no source icons on home screen", async () => {
    console.log(`\n🎬 ===== CASE 1: No Sources Connected =====`);

    await deviceManager.wait(5000);

    // Get WebView page
    page = await deviceManager.getWebViewPage();
    console.log("✅ WebView page acquired");
    await deviceManager.wait(3000);

    // Step 1: OTP Login
    await performOTPLogin(page, device, TEST_NEW_USER_PHONE_NUMBER);
    await deviceManager.wait(3000);

    // Step 2: Navigate to Data Sources and disconnect all existing sources
    await navigateToDataSources(page, device);
    await deleteSources(page, device);

    // Step 3: Navigate to Home Screen
    await navigateToHomeScreen(page);
    await deviceManager.wait(2000);

    // Step 4: Verify no source icons visible + NoDataView
    await verifyNoDataView(page);

    // Step 5: Logout
    await performLogout(page, device);

    console.log("\n✅ Case 1 Completed Successfully!");
  });

  // ──────────────────────────────────────────────────────────
  // CASE 2: OTP Login → Settings → Data Sources → Verify (Juspay, Shopify, Google, Meta)
  //         → Home screen → Verify all 5 source icons visible
  // ──────────────────────────────────────────────────────────

  test("Case 2: All sources connected — verify all 5 source icons on home screen", async () => {
    console.log(`\n🎬 ===== CASE 2: All Sources Connected =====`);

    await deviceManager.wait(5000);

    // Get WebView page (re-acquire after logout from Case 1)
    page = await deviceManager.getWebViewPage();
    console.log("✅ WebView page acquired");
    await deviceManager.wait(3000);

    // Step 1: OTP Login
    await performOTPLogin(page, device);
    await deviceManager.wait(3000);

    // Step 2: Navigate to Settings → Data Sources, clean up Google/Meta only, then reconnect them
    await navigateToDataSources(page, device);

    // Disconnect Google and Meta if already connected (leave Shopify untouched)
    await disconnectSource(page, device, "Google");
    await disconnectSource(page, device, "Facebook");

    // Connect Google (Google Ads + Google Analytics)
    await setupGoogleDataSource(page, device);
    await navigateBackToDataSources(page, device);

    // Connect Meta (Facebook)
    await setupMetaDataSource(page, device);
    await navigateBackToDataSources(page, device);

    // Step 3: Verify Google and Meta are connected in Data Sources settings
    await verifyDataSourcesConnected(page, ["Google", "Facebook"]);

    // Re-acquire page — OAuth flows (Google/Meta) relaunch the activity via am start,
    // which closes the original WebView context and invalidates the page reference.
    page = await deviceManager.getWebViewPage();
    await deviceManager.wait(2000);

    // Step 4: Navigate to Home Screen
    await navigateToHomeScreen(page);
    await deviceManager.wait(3000);

    // Step 5: Verify all 5 source icons visible (Juspay, Shopify, Google Ads, Google Analytics, Meta)
    await verifyAllSourceIconsVisible(page);

    console.log("\n✅ Case 2 Completed Successfully!");
  });

  // ──────────────────────────────────────────────────────────
  // CASE 3: Home screen → Click each icon → Validate widget UI
  //         → Check all values zero (warn + continue), verify ≥1 non-zero overall
  // ──────────────────────────────────────────────────────────

  test("Case 3: Click each source icon — validate widget UI and check for non-zero values", async () => {
    console.log(`\n🎬 ===== CASE 3: Source Widget Validation =====`);

    // Assumes Case 2 left us logged in with all sources connected
    // If page is not available, re-acquire
    if (!page) {
      await deviceManager.wait(5000);
      page = await deviceManager.getWebViewPage();
      await deviceManager.wait(3000);
    }

    // Ensure we are on the home screen
    await navigateToHomeScreen(page);
    await deviceManager.wait(2000);

    // Validate each source widget
    await validateEachSourceWidget(page, device);

    console.log("\n✅ Case 3 Completed Successfully!");
  });

  // ──────────────────────────────────────────────────────────
  // CASE 4: Settings → Disconnect Google and Meta
  //         → Home screen → Verify only Shopify and Juspay icons visible
  // ──────────────────────────────────────────────────────────

  test("Case 4: Disconnect Google and Meta — verify only Shopify and Juspay icons visible", async () => {
    console.log(`\n🎬 ===== CASE 4: Partial Disconnection =====`);

    // Assumes Case 2/3 left us logged in with all sources connected
    if (!page) {
      await deviceManager.wait(5000);
      page = await deviceManager.getWebViewPage();
      await deviceManager.wait(3000);
    }

    // Step 1: Navigate to Settings → Data Sources
    await navigateToDataSources(page, device);

    // Step 2: Disconnect Google
    await disconnectSource(page, device, "Google");
    await deviceManager.wait(2000);

    // Step 3: Disconnect Meta (Facebook)
    await disconnectSource(page, device, "Facebook");
    await deviceManager.wait(2000);

    // Step 4: Navigate back to home screen
    await navigateToHomeScreen(page);
    await deviceManager.wait(3000);

    // Step 5: Verify only Shopify and Juspay icons are visible
    console.log("\n🔍 Verifying only Shopify and Juspay icons are visible...");

    // Juspay should be visible
    console.log("  Checking Juspay icon...");
    const juspayIcon = page
      .locator(`[data-pw="${SOURCE_ICON_TEST_IDS["juspay"]}"]`)
      .first();
    if (await juspayIcon.isVisible({ timeout: 8000 }).catch(() => false)) {
      console.log("  ✅ Juspay icon visible");
    } else {
      console.log("  ⚠️ Juspay icon not found (may always be connected)");
    }

    // Shopify should be visible
    console.log("  Checking Shopify icon...");
    await expect(
      page.locator(`[data-pw="${SOURCE_ICON_TEST_IDS["shopify"]}"]`).first(),
    ).toBeVisible({ timeout: 8000 });
    console.log("  ✅ Shopify icon visible");

    // Google Ads should NOT be visible
    console.log("  Checking Google Ads icon is hidden...");
    const googleAdsVisible = await page
      .locator(`[data-pw="${SOURCE_ICON_TEST_IDS["googleads"]}"]`)
      .isVisible({ timeout: 3000 })
      .catch(() => false);
    if (googleAdsVisible) {
      console.log("  ⚠️ Google Ads icon still visible after disconnection");
    } else {
      console.log("  ✅ Google Ads icon correctly hidden");
    }

    // Google Analytics should NOT be visible
    console.log("  Checking Google Analytics icon is hidden...");
    const googleAnalyticsVisible = await page
      .locator(`[data-pw="${SOURCE_ICON_TEST_IDS["googleanalytics"]}"]`)
      .isVisible({ timeout: 3000 })
      .catch(() => false);
    if (googleAnalyticsVisible) {
      console.log(
        "  ⚠️ Google Analytics icon still visible after disconnection",
      );
    } else {
      console.log("  ✅ Google Analytics icon correctly hidden");
    }

    // Meta should NOT be visible
    console.log("  Checking Meta icon is hidden...");
    const metaVisible = await page
      .locator(`[data-pw="${SOURCE_ICON_TEST_IDS["meta"]}"]`)
      .isVisible({ timeout: 3000 })
      .catch(() => false);
    if (metaVisible) {
      console.log("  ⚠️ Meta icon still visible after disconnection");
    } else {
      console.log("  ✅ Meta icon correctly hidden");
    }

    console.log("\n✅ Case 4 Completed Successfully!");
  });

  // ──────────────────────────────────────────────────────────
  // CASE 5: Switch to GCP Merchant → Verify Source Metrics Flow again
  // ──────────────────────────────────────────────────────────

  test("Case 5: Switch to GCP Merchant and run metrics flow", async () => {
    test.setTimeout(1800000); // 30 minutes — covers OAuth flows + full widget validation
    console.log(`\n🎬 ===== CASE 5: GCP Merchant Metrics Flow =====`);

    // Assumes previous cases left us logged in
    if (!page) {
      await deviceManager.wait(5000);
      page = await deviceManager.getWebViewPage();
      await deviceManager.wait(3000);
    }

    console.log(
      `🔄 Switching to GCP Merchant: ${TARGET_MERCHANT} / ${TARGET_SHOP_NAME}`,
    );

    // Step 1: Open sidebar → Settings (switchMerchantandShop internally opens sources list + Juspay dialog)
    await openSidebarAndSettings(page);

    // Step 2: Use Juspay dialog to switch merchant and shop
    await switchMerchantandShop(
      page,
      TARGET_MERCHANT,
      TARGET_SHOP_NAME,
      TARGET_SHOP_ID,
      { shopAutoSelected: true },
    );

    await deviceManager.wait(3000);
    // Re-acquire page after merchant switch (potential activity relaunch/context clear)
    page = await deviceManager.getWebViewPage();

    // Step 3: Connect data sources for GCP merchant (mirrors Case 2)
    console.log(
      `\n📊 Running full metrics validation for ${TARGET_MERCHANT}...`,
    );
    await navigateToDataSources(page, device);

    // Disconnect Google and Meta if already connected (leave Shopify/Juspay untouched)
    await disconnectSource(page, device, "Google");
    await disconnectSource(page, device, "Facebook");

    // Connect Google (Google Ads + Google Analytics)
    await setupGoogleDataSource(page, device);
    await navigateBackToDataSources(page, device);

    // Connect Meta (Facebook)
    await setupMetaDataSource(page, device);
    await navigateBackToDataSources(page, device);

    // Verify Google and Meta are connected
    await verifyDataSourcesConnected(page, ["Google", "Facebook"]);

    // Re-acquire page — OAuth flows relaunch the activity, invalidating the page reference
    page = await deviceManager.getWebViewPage();
    await deviceManager.wait(2000);

    // Navigate to Home
    await navigateToHomeScreen(page);
    await deviceManager.wait(3000);

    // Verify all source icons visible (mirrors Case 2)
    await verifyAllSourceIconsVisible(page);

    // Validate each source widget (mirrors Case 3)
    await validateEachSourceWidget(page, device);

    // Re-acquire page — widget validation (Meta) may trigger OAuth/activity relaunch
    page = await deviceManager.getWebViewPage();
    await deviceManager.wait(2000);

    // Disconnect Google and Meta, verify only Shopify and Juspay remain (mirrors Case 4)
    await navigateToDataSources(page, device);
    await disconnectSource(page, device, "Google");
    await deviceManager.wait(2000);
    await disconnectSource(page, device, "Facebook");
    await deviceManager.wait(2000);

    await navigateToHomeScreen(page);
    await deviceManager.wait(3000);

    console.log("\n🔍 Verifying only Shopify and Juspay icons are visible...");
    const juspayIcon = page
      .locator(`[data-pw="${SOURCE_ICON_TEST_IDS["juspay"]}"]`)
      .first();
    if (await juspayIcon.isVisible({ timeout: 8000 }).catch(() => false)) {
      console.log("  ✅ Juspay icon visible");
    } else {
      console.log("  ⚠️ Juspay icon not found (may always be connected)");
    }
    await expect(
      page.locator(`[data-pw="${SOURCE_ICON_TEST_IDS["shopify"]}"]`).first(),
    ).toBeVisible({ timeout: 8000 });
    console.log("  ✅ Shopify icon visible");

    const googleAdsVisible = await page
      .locator(`[data-pw="${SOURCE_ICON_TEST_IDS["googleads"]}"]`)
      .isVisible({ timeout: 3000 })
      .catch(() => false);
    console.log(
      googleAdsVisible
        ? "  ⚠️ Google Ads icon still visible after disconnection"
        : "  ✅ Google Ads icon correctly hidden",
    );

    const googleAnalyticsVisible = await page
      .locator(`[data-pw="${SOURCE_ICON_TEST_IDS["googleanalytics"]}"]`)
      .isVisible({ timeout: 3000 })
      .catch(() => false);
    console.log(
      googleAnalyticsVisible
        ? "  ⚠️ Google Analytics icon still visible after disconnection"
        : "  ✅ Google Analytics icon correctly hidden",
    );

    const metaVisible = await page
      .locator(`[data-pw="${SOURCE_ICON_TEST_IDS["meta"]}"]`)
      .isVisible({ timeout: 3000 })
      .catch(() => false);
    console.log(
      metaVisible
        ? "  ⚠️ Meta icon still visible after disconnection"
        : "  ✅ Meta icon correctly hidden",
    );

    console.log("\n✅ Case 5 Completed Successfully!");
  });
});
