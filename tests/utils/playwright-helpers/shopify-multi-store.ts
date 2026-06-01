/**
 * Shopify Multi-Store Helper Functions (BZ-1378)
 * Playwright E2E helpers for Shopify multi-store management flow.
 *
 * These run inside an Android WebView via Puppeteer-style page interaction.
 */

import { AndroidDevice, Page, expect } from "@playwright/test";
import { verifyElement, wait } from "../element-helpers";
import { AppLocators } from "../../locators/app.locators";
import { generateTOTP } from "./data-sources";

const L = AppLocators.shopifyMultiStore;

// ─── UTILITY FUNCTIONS ────────────────────────────────────────────────────────

/**
 * Check if Shopify is already connected by looking for the connect button.
 * If connect button is NOT visible → Shopify IS connected.
 */
export async function isShopifyConnected(page: Page): Promise<boolean> {
  const visible = await page
    .locator(L.connectShopify)
    .isVisible({ timeout: 3000 })
    .catch(() => false);
  return !visible;
}

/**
 * Count how many shops are listed in the ManageShopifyModal.
 */
export async function getShopCount(page: Page): Promise<number> {
  return page.locator(`${L.shopifyStoresList} ${L.shopListItem}`).count();
}

/**
 * Get the name of the currently selected/active shop.
 * ManageShopifyModal renders shop names inside Button component's .button-text span
 * within a .selector-button-wrapper.selected div.
 */
export async function getActiveShopName(page: Page): Promise<string> {
  return (
    (await page
      .locator(
        `${L.shopifyStoresList} ${L.selectedShopWrapper} ${L.shopNameText}`,
      )
      .textContent()) ?? ""
  );
}

/**
 * Get the text of the manage/add-more button in DataSourceModal.
 */
export async function getManageButtonText(page: Page): Promise<string> {
  return (await page.locator(L.manageShopifyButton).textContent()) ?? "";
}

// ─── NAVIGATION ───────────────────────────────────────────────────────────────

/**
 * Navigate from the Home page → open sidebar → Settings → Data Sources.
 * On Android app: clicks the merchant/account button to toggle sidebar,
 * then clicks sidebar-v2-footer area to open settings, then clicks source-count
 * to navigate to data sources page.
 */
export async function navigateToDataSources(page: Page): Promise<void> {
  console.log("\n📋 Navigating to Data Sources...");

  // Step 1: Open sidebar (handleMerchantClick toggles sidebar for logged-in users)
  console.log("   🔍 Opening Sidebar...");
  await page.locator('[data-pw="homepage-header-merchant"]').click();
  await wait(1000);

  // Step 2: Wait for sidebar to be visible, then click settings
  console.log("   ⚙️  Opening Settings...");
  await page
    .locator('[data-pw="sidebar-v2-footer"]')
    .waitFor({ state: "visible", timeout: 5000 });
  await page.locator('[data-pw="sidebar-v2-footer"]').click();
  await wait(1000);

  // Step 3: Verify Settings page loaded — AI settings uses testId: 'settings'
  await verifyElement(page, '[data-pw="settings"]', "Settings Page");

  // Step 4: Click source-count to navigate to Data Sources
  console.log("   📊 Clicking source count...");
  await page.locator(L.sourceCount).click();
  await page.waitForURL("**/ai/settings/sources/data**", { timeout: 15000 });
  await verifyElement(page, L.dataSourcesHeading, "Data Sources Heading");
  console.log("✅ Data Sources page loaded");
}

// ─── PHASE 0: CLEANUP ─────────────────────────────────────────────────────────

/**
 * PHASE 0 — Clean up any pre-existing Shopify shops before the test starts.
 *
 * Handles 3 cases:
 *   - 0 shops: skip cleanup, already on data sources page ✅
 *   - 1 shop ("Add More"): click disconnect-button → confirm → auto-redirect ✅
 *   - N shops ("N available"): loop remove all via ManageShopifyModal ✅
 *
 * After this function, we are guaranteed to be on /ai/settings/sources/data
 * with connect-Shopify button visible.
 */
export async function cleanupExistingShopifyStores(page: Page): Promise<void> {
  console.log("\n🧹 ===== PHASE 0: Cleanup Pre-existing Shopify Stores =====");

  // Step 1: Navigate Settings → Data Sources
  await navigateToDataSources(page);

  // Step 2: Check if Shopify is connected at all
  const connected = await isShopifyConnected(page);
  if (!connected) {
    console.log(
      "✅ No Shopify connected — cleanup not needed. Ready for Phase 1.",
    );
    return;
  }

  console.log("⚠️  Shopify already connected — cleaning up...");

  // Step 3: Open DataSourceModal
  await page.locator(L.shopifyConnectedCard).click();
  await verifyElement(page, L.dataSourceModal, "DataSourceModal");

  // Step 4: Read button text to determine how many shops exist
  const btnText = (
    (await page.locator(L.manageShopifyButton).textContent()) ?? ""
  ).trim();
  console.log(`   Manage button text: "${btnText}"`);

  if (btnText.includes("Add More")) {
    // ── CASE A: Only 1 shop — remove via ManageShopifyModal (disconnect-button doesn't exist for Shopify)
    console.log("   1 shop found → removing via ManageShopifyModal");
    await page.locator(L.manageShopifyButton).click();
    await verifyElement(page, L.manageModalContainer, "ManageShopifyModal");

    // Click Remove on the single shop
    const shopItem = page
      .locator(`${L.shopifyStoresList} ${L.shopListItem}`)
      .first();
    await shopItem.locator("button").filter({ hasText: "Remove" }).click();

    // Confirm removal
    await verifyElement(page, L.deleteConfirmModal, "Delete Confirm Modal");
    await page.locator(L.confirmDeleteButton).click();

    // Last (and only) shop removed → full disconnect → auto-redirect to data sources page
    await page
      .locator(L.manageModalContainer)
      .waitFor({ state: "hidden", timeout: 15000 });
    // Wait for DataSourceModal to close (disconnect closes it)
    await page
      .locator(L.dataSourceModal)
      .waitFor({ state: "hidden", timeout: 10000 });
    // Verify connect-Shopify button is now visible (Shopify moved to "available connectors")
    await verifyElement(
      page,
      L.connectShopify,
      "connect-Shopify button (after cleanup)",
    );
    console.log(
      "✅ Single shop disconnected — redirected to data sources page",
    );
  } else {
    // ── CASE B: Multiple shops ("N available") — remove one by one
    const match = btnText.match(/(\d+)\s+available/);
    const shopCount = match ? parseInt(match[1], 10) : 0;
    if (shopCount < 2) {
      throw new Error(`Unexpected manage button text: "${btnText}"`);
    }

    // Open ManageShopifyModal
    await page.locator(L.manageShopifyButton).click();
    await verifyElement(page, L.manageModalContainer, "ManageShopifyModal");

    // Remove shops one by one (always click Remove on the first item)
    for (let i = shopCount; i > 0; i--) {
      console.log(`   Removing shop ${shopCount - i + 1} of ${shopCount}...`);

      // Each shop row has a Remove button with testId "remove-shopify-{shopUrl}"
      // We target the first list item's Remove button generically
      const firstItem = page
        .locator(`${L.shopifyStoresList} ${L.shopListItem}`)
        .first();
      const removeBtn = firstItem
        .locator("button")
        .filter({ hasText: "Remove" });
      await removeBtn.click();

      // Confirm removal
      await verifyElement(page, L.deleteConfirmModal, "Delete Confirm Modal");
      await page.locator(L.confirmDeleteButton).click();

      if (i === 1) {
        // Last shop removed → full disconnect happens in-place (no URL change)
        // Wait for ManageShopifyModal to close
        await page
          .locator(L.manageModalContainer)
          .waitFor({ state: "hidden", timeout: 15000 });
        // DataSourceModal also closes after disconnect
        await page
          .locator(L.dataSourceModal)
          .waitFor({ state: "hidden", timeout: 10000 });
        // Verify we're back on data sources page with connect-Shopify visible
        await verifyElement(
          page,
          L.connectShopify,
          "connect-Shopify button (after last shop removed)",
        );
        console.log("✅ Last shop removed — back on data sources page");
      } else {
        // More shops remain — stay in ManageShopifyModal
        await page
          .locator(L.deleteConfirmModal)
          .waitFor({ state: "hidden", timeout: 10000 });
        await verifyElement(
          page,
          L.manageModalContainer,
          "ManageShopifyModal still open",
        );
        await wait(1000);
      }
    }
  }

  // Step 5: Final verification — connect-Shopify button must be visible
  await verifyElement(
    page,
    L.connectShopify,
    "connect-Shopify button (after cleanup)",
  );
  console.log("✅ Cleanup complete — ready for fresh test run");
}

// ─── PHASE 1: CONNECT ─────────────────────────────────────────────────────────

/**
 * Shared OAuth flow used for both 1st and subsequent store connections.
 * Fills the shop URL in LoginModal, clicks connect, handles TOTP + account chooser.
 *
 * LoginModal renders:
 *   - Wrapper div with data-pw="input-shop-name" containing an <input name="shop-domain">
 *   - Connect button wrapper div with data-pw="shopify-connect-button" containing a <Button>
 */
export async function connectShopifyStore(
  page: Page,
  device: AndroidDevice,
  shopUrl: string,
): Promise<void> {
  console.log(`\n🛍️  Connecting Shopify store: ${shopUrl}`);

  await verifyElement(page, L.shopifyInputWrapper, "Shopify Input Wrapper");
  await page.locator(L.shopifyInputField).fill(shopUrl);
  await page.locator(`${L.shopifyConnectButton} button`).click();
  await wait(5000);

  const secret = process.env.TEST_SHOPIFY_TOTP_SECRET || "";
  if (secret) {
    try {
      console.log("🔐 Generating TOTP...");
      const code = generateTOTP(secret);
      const tfaInput = page.locator("#account_tfa_code");
      if (await tfaInput.isVisible({ timeout: 5000 })) {
        await tfaInput.fill(code);
        await page.locator("button:not([disabled])").click();
      }
    } catch {
      console.log("ℹ️  No TOTP required");
    }
  }

  const accountName = process.env.TEST_GOOGLE_ACCOUNT_NAME || "";
  if (accountName) {
    try {
      await device.tap({ text: accountName }, { timeout: 5000 });
    } catch {
      console.log("ℹ️  No account chooser");
    }
  }

  await wait(5000);

  try {
    await device.tap({ text: "Remind me next time" }, { timeout: 2000 });
  } catch {
    /* not always present */
  }

  // NOTE: Do NOT call device.shell('am start ...') here.
  // The app should auto-redirect after OAuth. If it doesn't,
  // the caller handles bringing the app back and re-acquiring the page.
  await wait(3000);
  console.log(`✅ Store connected: ${shopUrl}`);
}

/**
 * PHASE 1 — Connect the first Shopify store.
 * Assumes we are already on the data sources page with connect-Shopify visible.
 * After OAuth, waits for redirect to /ai.
 */
export async function connectFirstShopifyStore(
  page: Page,
  device: AndroidDevice,
  shopUrl: string = "test-shop-1.myshopify.com",
  getNewPage?: () => Promise<Page>,
): Promise<Page> {
  console.log("\n⚡ ===== PHASE 1: Connect First Shopify Store =====");
  await page.locator(L.connectShopify).click();
  await wait(2000);
  await connectShopifyStore(page, device, shopUrl);
  await device.shell("am start -n in.juspay.lighthouse.beta/.MainActivity");
  await wait(5000);

  let activePage = page;
  if (getNewPage) {
    console.log("🔄 Re-acquiring WebView page after OAuth...");
    activePage = await getNewPage();
    console.log("✅ New WebView page acquired");
  }

  // Now wait for the /ai URL on the fresh page reference
  try {
    await activePage.waitForURL("**/ai", { timeout: 15000 });
  } catch {
    // Page may already be on /ai — check current URL
    const currentUrl = activePage.url();
    console.log(`   Current URL: ${currentUrl}`);
    if (!currentUrl.includes("/ai")) {
      throw new Error(`Expected /ai but got: ${currentUrl}`);
    }
  }
  console.log("✅ Redirected to /ai after OAuth");
  return activePage;
}

// ─── PHASE 2: DATA SOURCE MODAL ───────────────────────────────────────────────

/**
 * Open the Shopify DataSourceModal by clicking the connected Shopify card.
 */
export async function openShopifyDataSourceModal(page: Page): Promise<void> {
  console.log("\n🪟 Opening Shopify DataSourceModal...");
  await page.locator(L.shopifyConnectedCard).click();
  await verifyElement(page, L.dataSourceModal, "DataSourceModal");
  console.log("✅ DataSourceModal open");
}

/**
 * Verify the DataSourceModal state — active store label and manage button text.
 * @param expectedButtonText e.g. 'Add More' or '2 available'
 */
export async function verifyDataSourceModal(
  page: Page,
  expectedButtonText: string,
): Promise<void> {
  console.log(
    `\n🔍 Verifying DataSourceModal (expect button: "${expectedButtonText}")...`,
  );
  await verifyElement(page, L.activeStoreLabel, "Active Store Label");
  const btnText = await getManageButtonText(page);
  expect(btnText.trim()).toContain(expectedButtonText);
  console.log(`✅ Button text confirmed: "${btnText.trim()}"`);
}

/**
 * Open the ManageShopifyModal by clicking the manage/add-more button.
 */
export async function openManageShopifyModal(page: Page): Promise<void> {
  console.log("\n📂 Opening ManageShopifyModal...");
  await page.locator(L.manageShopifyButton).click();
  await verifyElement(
    page,
    L.manageModalContainer,
    "ManageShopifyModal Container",
  );
  await verifyElement(page, L.shopifyStoresList, "Shopify Stores List");
  console.log("✅ ManageShopifyModal open");
}

/**
 * Verify the shop list has the expected number of shops.
 * Also checks that a selected radio, add-another, and confirm buttons are present.
 *
 * ManageShopifyModal uses:
 *   - .selector-button-wrapper.selected  (div wrapping the selected shop's Button)
 *   - [data-pw="add-another-shopify-store-button"]
 *   - [data-pw="confirm-shopify-selection-button"]
 */
export async function verifyShopList(
  page: Page,
  expectedCount: number,
): Promise<void> {
  console.log(`\n🔢 Verifying shop list (expect ${expectedCount} shop(s))...`);
  const count = await getShopCount(page);
  expect(count).toBe(expectedCount);
  await verifyElement(page, L.selectedShopWrapper, "Selected Shop Wrapper");
  await verifyElement(page, L.addAnotherStore, "Add Another Store Button");
  await verifyElement(page, L.confirmSelection, "Confirm Selection Button");
  console.log(`✅ Shop list verified: ${count} shop(s)`);
}

// ─── PHASE 3: ADD SECOND STORE ────────────────────────────────────────────────

/**
 * PHASE 3 — Add a second Shopify store from within ManageShopifyModal.
 * Clicks "Add another Store", runs OAuth, then verifies DataSourceModal reappears
 * with "2 available" button text.
 */
export async function addSecondShopifyStore(
  page: Page,
  device: AndroidDevice,
  shopUrl: string = "test-shop-2.myshopify.com",
): Promise<void> {
  console.log(
    `\n➕ ===== PHASE 3: Add Second Shopify Store (${shopUrl}) =====`,
  );
  await page.locator(L.addAnotherStore).click();
  await wait(2000);
  // LoginModal opens — run OAuth
  await connectShopifyStore(page, device, shopUrl);
  // After OAuth, DataSourceModal should reappear (not /ai redirect for 2nd store)
  await verifyElement(
    page,
    L.dataSourceModal,
    "DataSourceModal after 2nd store",
    20000,
  );
  // Verify button now shows "2 available"
  const btnText = await getManageButtonText(page);
  expect(btnText.trim()).toContain("2 available");
  console.log('✅ Second store added, button shows "2 available"');
}

// ─── PHASE 4: MANAGE SHOPS ────────────────────────────────────────────────────

/**
 * Remove a shop with or without confirmation.
 *
 * - Always targets the NON-selected shop item (the one without .selector-button-wrapper.selected).
 * - confirmRemoval=true  → clicks "Yes, remove" (data-pw="remove-source") → verifies 1 shop remains
 * - confirmRemoval=false → clicks "Cancel" (data-pw="cancel-delete-source") → verifies 2 shops remain
 *
 * Returns the name of the shop that was targeted for removal.
 */
export async function removeShopWithConfirmation(
  page: Page,
  confirmRemoval: boolean,
): Promise<{ removedShopName: string }> {
  console.log(`\n🗑️  Remove shop (confirm: ${confirmRemoval})...`);

  // Target the unselected shop's list item
  // Each .selector-list-item contains a .selector-button-wrapper (selected or not) and a Remove button
  const unselectedItem = page
    .locator(
      `${L.shopifyStoresList} ${L.shopListItem}:has(${L.unselectedShopWrapper})`,
    )
    .first();

  // Read shop name from the Button's .button-text inside the unselected wrapper
  const removedShopName =
    (await unselectedItem
      .locator(`${L.unselectedShopWrapper} ${L.shopNameText}`)
      .textContent()) ?? "unknown";
  console.log(`   Targeting shop: "${removedShopName}"`);

  // Click the Remove button within that item
  await unselectedItem.locator("button").filter({ hasText: "Remove" }).click();

  // Delete confirmation modal appears (DataSourceDeleteModal)
  await verifyElement(page, L.deleteConfirmModal, "Delete Confirmation Modal");
  await verifyElement(page, L.cancelDeleteButton, "Cancel Delete Button");
  await verifyElement(page, L.confirmDeleteButton, "Confirm Delete Button");

  if (confirmRemoval) {
    // Click "Yes, remove" button
    await page.locator(L.confirmDeleteButton).click();
    await page
      .locator(L.deleteConfirmModal)
      .waitFor({ state: "hidden", timeout: 10000 });
    // ManageShopifyModal should still be visible
    await verifyElement(
      page,
      L.manageModalContainer,
      "ManageShopifyModal still visible",
    );
    const remaining = await getShopCount(page);
    expect(remaining).toBe(1);
    // Removed shop name should no longer appear in the list
    const allNames = await page
      .locator(`${L.shopifyStoresList} ${L.shopNameText}`)
      .allTextContents();
    expect(allNames).not.toContain(removedShopName);
    console.log(`✅ Shop removed. 1 shop remains.`);
  } else {
    // Click "Cancel" button
   await page.locator(L.cancelDeleteButton).click(); 
    await page
      .locator(L.deleteConfirmModal)
      .waitFor({ state: "hidden", timeout: 10000 });
    const remaining = await getShopCount(page);
    expect(remaining).toBe(2);
    console.log("✅ Removal cancelled — 2 shops still present");
  }

  return { removedShopName };
}

/**
 * Switch the active shop in ManageShopifyModal.
 * Clicks the unselected radio, confirms, then verifies DataSourceModal shows the new shop.
 */
export async function switchActiveShop(page: Page): Promise<void> {
  console.log("\n🔄 Switching active shop...");
  const currentActive = await getActiveShopName(page);
  console.log(`   Current active: "${currentActive}"`);

  // Click the unselected shop's button (inside the .selector-button-wrapper:not(.selected))
  await page
    .locator(`${L.shopifyStoresList} ${L.unselectedShopWrapper} button`)
    .first()
    .click();
  await wait(500);

  // Verify the wrapper now has .selected class
  const newActive = await getActiveShopName(page);
  expect(newActive).not.toBe(currentActive);

  // Confirm the selection
  await page.locator(L.confirmSelection).click();
  await verifyElement(page, L.dataSourceModal, "DataSourceModal after switch");
  await verifyElement(page, L.activeStoreLabel, "Active Store Label");
  console.log(`✅ Switched active shop to: "${newActive}"`);
}

// ─── PHASE 5: NAVIGATION ──────────────────────────────────────────────────────

/**
 * Close ManageShopifyModal via the back button (header left arrow image).
 *
 * ManageShopifyModal has NO dedicated data-pw for the back button.
 * The Modal component renders a headerLeftImage (left arrow icon) that dispatches
 * headerLeftImageClick → which the ManageShopifyModal maps to its 'back' event.
 * We target it via: [data-pw="manage-shopify-modal-container"] .header-left-image
 * Fallback: first <img> in the modal header.
 */
export async function closeManageShopifyModalViaBack(
  page: Page,
): Promise<void> {
  console.log("\n⬅️  Navigating back from ManageShopifyModal...");

  // Modal component renders: <div class="header"> → <div> → <img class="header-left-img">
  // There is NO .modal-header class and NO data-pw on the back button wrapper.
  const backArrow = page
    .locator(`${L.manageModalContainer} img.header-left-img`)
    .first();

  await backArrow.waitFor({ state: "visible", timeout: 5000 });
  await backArrow.click();

  await page
    .locator(L.manageModalContainer)
    .waitFor({ state: "hidden", timeout: 10000 });
  await verifyElement(
    page,
    L.dataSourceModal,
    "DataSourceModal visible after back",
  );
  console.log("✅ Back nav works — DataSourceModal still visible");
}

/**
 * Close the DataSourceModal via the close button.
 * Verifies that the data sources page heading is visible afterwards.
 */
export async function closeDataSourceModal(page: Page): Promise<void> {
  console.log("\n❌ Closing DataSourceModal...");
  await page.locator(L.closeModal).click();
  await page
    .locator(L.dataSourceModal)
    .waitFor({ state: "hidden", timeout: 10000 });
  await verifyElement(
    page,
    L.dataSourcesHeading,
    "Data Sources heading visible",
  );
  console.log("✅ DataSourceModal closed");
}
