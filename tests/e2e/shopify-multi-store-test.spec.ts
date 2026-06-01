/**
 * Shopify Multi-Store E2E Test (BZ-1378)
 *
 * Tests the complete Shopify multi-store management flow:
 *   Phase 0: Cleanup any pre-existing Shopify shops (idempotent)
 *   Phase 1: Connect first Shopify store via OAuth
 *   Phase 2: Verify DataSourceModal (1 shop) + open ManageShopifyModal
 *   Phase 3: Add second Shopify store
 *   Phase 4: Manage 2 shops — cancel removal, confirm removal
 *   Phase 5: Back navigation + close modal
 *
 * Note: Navigation to Settings page is handled externally (app starts there).
 * OAuth flow reuses existing helpers from data-sources.ts.
 */

import { test, Page } from "@playwright/test";
import {
  deviceManager,
  getCurrentAppInfo,
  isFreshInstallEnabled,
} from "../utils/driver/device-manager";
import {
  cleanupExistingShopifyStores,
  connectFirstShopifyStore,
  navigateToDataSources,
  openShopifyDataSourceModal,
  verifyDataSourceModal,
  openManageShopifyModal,
  verifyShopList,
  addSecondShopifyStore,
  removeShopWithConfirmation,
  closeManageShopifyModalViaBack,
  closeDataSourceModal,
} from "../utils/playwright-helpers/shopify-multi-store";

test.describe("Shopify Multi-Store Management", () => {
  let device: any;
  let page: Page;
  const appInfo = getCurrentAppInfo();

  test.beforeAll(async () => {
    console.log(`\n🚀 Starting Shopify Multi-Store Test`);
    console.log(`📱 App: ${appInfo.name}`);
    console.log(`🔄 Fresh Install: ${isFreshInstallEnabled()}`);

    device = await deviceManager.connect();
    console.log("✅ Connected to already-running app (manual login assumed)");
  });

  test.afterAll(async () => {
    await deviceManager.close();
    console.log("✅ Test cleanup complete");
  });

  test("Shopify multi-store complete flow", async () => {
    console.log(`\n🎬 ===== SHOPIFY MULTI-STORE TEST =====`);

    await deviceManager.wait(5000);

    // Get WebView page
    console.log("🔄 Getting WebView page...");
    page = await deviceManager.getWebViewPage();
    console.log("✅ WebView page acquired");
    await deviceManager.wait(2000);

    // ── PHASE 0: Cleanup pre-existing Shopify shops ───────────────────────────
    await cleanupExistingShopifyStores(page);

    // ── PHASE 1: Connect first Shopify store ──────────────────────────────────
    const shop1Url =
      process.env.TEST_SHOPIFY_SHOP_NAME || "d2c-store-beta.myshopify.com";
    page = await connectFirstShopifyStore(page, device, shop1Url, async () => {
      return await deviceManager.getWebViewPage();
    });

    // After OAuth, app redirects to /ai — navigate back to data sources
    await navigateToDataSources(page);

    // ── PHASE 2: DataSourceModal with 1 shop ─────────────────────────────────
    await openShopifyDataSourceModal(page);
    await verifyDataSourceModal(page, "Add More");

    // Open ManageShopifyModal and verify 1 shop in list
    await openManageShopifyModal(page);
    await verifyShopList(page, 1);

    // ── PHASE 3: Add second Shopify store ─────────────────────────────────────
    const shop2Url =
      process.env.TEST_SHOPIFY_SHOP_NAME_2 || "d2cmerino.myshopify.com";
    await addSecondShopifyStore(page, device, shop2Url);

    // ── PHASE 4: Manage 2 shops ───────────────────────────────────────────────
    await openManageShopifyModal(page);
    await verifyShopList(page, 2);

    // Test 13: Cancel removal — verify count stays at 2
    await removeShopWithConfirmation(page, false);

    // Tests 11+12: Confirm removal of non-active shop — verify 1 shop remains
    await removeShopWithConfirmation(page, true);

    // ── PHASE 5: Navigation ───────────────────────────────────────────────────
    await closeManageShopifyModalViaBack(page);
    await closeDataSourceModal(page);

    console.log("\n✅ Shopify Multi-Store Test Completed Successfully!");
  });
});
