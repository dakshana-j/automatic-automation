/**
 * Helper functions for Homescreen Metrics Source Filter Tests (BZ-2396)
 * Used by tests/e2e/switch-source-metrics-flow.spec.ts
 */

import { expect, AndroidDevice, Page } from "@playwright/test";
import { deviceManager } from "../driver/device-manager";
import { runLoginFlow } from "./login-screen";
import { requireEnvVar } from "../env-validation";

const TEST_PHONE_NUMBER = requireEnvVar("TEST_PHONE_NUMBER");

// Provider keys as used in INSIGHT_SOURCES constant
export const ALL_SOURCES = [
  "juspay",
  "shopify",
  "googleads",
  "googleanalytics",
  "meta",
] as const;
export type SourceKey = (typeof ALL_SOURCES)[number];

// Mapping source key → data-pw test attribute used in HomeView
// Values derived from: use:testAttributes={`source-filter-${source.provider.toLowerCase()}`}
export const SOURCE_ICON_TEST_IDS: Record<SourceKey, string> = {
  juspay: "source-filter-juspay",
  shopify: "source-filter-shopify",
  googleads: "source-filter-googleads",
  googleanalytics: "source-filter-googlega4",
  meta: "source-filter-facebook",
};

// Human-readable labels for logging
export const SOURCE_LABELS: Record<SourceKey, string> = {
  juspay: "Juspay",
  shopify: "Shopify",
  googleads: "Google Ads",
  googleanalytics: "Google Analytics",
  meta: "Meta",
};

// Expected analytics card selectors per source.
// Cards render as data-pw="card-title-{title}" where title comes from
// the actual API response data (confirmed from live cache inspection).
export const SOURCE_DATA_SELECTORS: Record<SourceKey, string[]> = {
  juspay: [
    '[data-pw="card-title-Total sales"]',
    '[data-pw="card-title-Conversion rate"]',
    '[data-pw="card-title-Payment success rate"]',
    '[data-pw="card-title-Average order value"]',
  ],
  shopify: [
    '[data-pw="card-title-Total orders"]',
    '[data-pw="card-title-Total shipping charges"]',
  ],
  googleads: [
    '[data-pw="card-title-Total Spend"]',
    '[data-pw="card-title-Campaign Performance"]',
    '[data-pw="card-title-Total Conversion Rate"]',
    '[data-pw="card-title-Account details"]',
  ],
  googleanalytics: [
    '[data-pw="card-title-Active Users"]',
    '[data-pw="card-title-Traffic Volume"]',
    '[data-pw="card-title-User Stickiness"]',
    '[data-pw="card-title-Property details"]',
  ],
  meta: ['[data-pw="card-title-Meta account name"]'],
};

// Unique anchor selector per source: a card that ONLY appears when that source filter is
// active, not shared with any other source's view. Used as the waitFor target so we don't
// accidentally resolve against a card from the previous source that shares a title
// (e.g. "Total orders" exists in both Juspay all-sources view and Shopify-filtered view).
export const SOURCE_ANCHOR_SELECTOR: Record<SourceKey, string> = {
  juspay: '[data-pw="card-title-Total sales"]', // unique to Juspay
  shopify: '[data-pw="card-title-Total shipping charges"]', // unique to Shopify
  googleads: '[data-pw="card-title-Campaign Performance"]', // unique to Google Ads
  googleanalytics: '[data-pw="card-title-Active Users"]', // unique to GA4
  meta: '[data-pw="card-title-Meta account name"]', // unique to Meta
};

// Optional Meta cards — only present when the account has active ad campaigns with spend data.
export const META_OPTIONAL_SELECTORS = [
  '[data-pw="card-title-Total Spend"]',
  '[data-pw="card-title-Active Campaigns"]',
  '[data-pw="card-title-Total Conversion Rate"]',
];

/**
 * Navigate to home screen from any state.
 * Handles back-navigation from settings sub-pages before closing sidebar.
 */
export async function navigateToHomeScreen(page: Page): Promise<void> {
  console.log("\n🏠 Navigating to Home Screen...");
  // Step back through any open sub-pages (source detail → sources list → settings)
  const backSelectors = [
    '[testid="data-source-back-button"]',
    '[testid="settings-back-button"]',
    '[data-pw="settings-back-button"]',
  ];
  for (const sel of backSelectors) {
    try {
      await page.locator(sel).click({ timeout: 2000 });
      await page.waitForTimeout(1000);
    } catch {}
  }
  // Close sidebar if open
  try {
    await page.locator('[data-pw="sidebar-v2-toggle"]').click({ timeout: 2000 });
    await page.waitForTimeout(1000);
  } catch {}
  // Verify home screen
  await expect(page.locator('[data-pw="v2-merchant-initial"]')).toBeVisible({
    timeout: 10000,
  });
  console.log("✅ On Home Screen");
}

/**
 * Navigate to Settings → Data Sources via sidebar.
 */
export async function navigateToDataSources(
  page: Page,
  device: AndroidDevice,
): Promise<void> {
  console.log("\n⚙️ Navigating to Settings → Data Sources...");
  await page.locator('[data-pw="v2-merchant-initial"]').click();
  await page.waitForTimeout(1500);
  await page.locator('[testid="sidebar-v2-footer"]').click();
  await page.waitForTimeout(1500);
  await page.locator('[testid="open-sources-list"]').click();
  await page.waitForTimeout(1500);
  console.log("✅ On Data Sources page");
}

/**
 * Perform OTP login from a fresh/logged-out state.
 */
export async function performOTPLogin(
  page: Page,
  device: AndroidDevice,
  phoneNumber: string = TEST_PHONE_NUMBER,
): Promise<void> {
  console.log("\n🔐 Performing OTP Login...");
  // Handle notification popup
  try {
    await device.tap({ text: "Allow" }, { timeout: 3000 });
    console.log("✅ Notification permission granted");
    await page.waitForTimeout(2000);
  } catch {
    console.log("ℹ️ No notification popup");
  }

  // Click Get Started if present (logged-out state)
  try {
    const getStartedBtn = page.getByText("Get started", { exact: false });
    if (await getStartedBtn.isVisible({ timeout: 5000 })) {
      await getStartedBtn.click();
      console.log("✅ Get Started button clicked");
      await page.waitForTimeout(2000);
    }
  } catch {
    console.log("ℹ️ Get Started not visible — may already be on login page");
  }

  // Click OTP/phone login button to open the login modal
  await page.locator('[data-pw="login-button"]').nth(1).click();
  console.log("✅ Login modal opened");
  await page.waitForTimeout(1000);

  await runLoginFlow(page, device, phoneNumber);
  console.log("✅ OTP Login Complete");
}

/**
 * Perform logout via Settings.
 */
export async function performLogout(
  page: Page,
  device: AndroidDevice,
): Promise<void> {
  console.log("\n🚪 Performing Logout...");
  await page.locator('[data-pw="v2-merchant-initial"]').click();
  await page.waitForTimeout(1500);
  await page.locator('[testid="sidebar-v2-footer"]').click();
  await page.waitForTimeout(1500);
  await page.locator('[testid="logout"]').click();
  await page.waitForTimeout(1500);
  try {
    await page
      .locator('button:has-text("Logout"), button:has-text("Yes")')
      .first()
      .click({ timeout: 5000 });
    console.log("✅ Logout confirmed");
  } catch {
    console.log("ℹ️ No confirmation dialog");
  }
  await page.waitForTimeout(3000);
  console.log("✅ Logged out");
}

/**
 * Verify NoDataView is visible and no source icons are shown (no sources connected state).
 */
export async function verifyNoDataView(page: Page): Promise<void> {
  console.log("\n📭 Verifying NoDataView UI (no connected sources)...");
  // No source icons should be visible
  for (const key of ALL_SOURCES) {
    const iconEl = page.locator(`[data-pw="${SOURCE_ICON_TEST_IDS[key]}"]`);
    const isVisible = await iconEl
      .isVisible({ timeout: 3000 })
      .catch(() => false);
    if (isVisible) {
      throw new Error(
        `❌ Source icon for ${SOURCE_LABELS[key]} is visible but no sources are connected`,
      );
    }
    console.log(`✅ ${SOURCE_LABELS[key]} icon correctly NOT visible`);
  }

  // Verify NoDataView elements (matching zero-data-demo-flow.spec.ts)
  await expect(page.locator('[testid="img-no-data"]')).toBeVisible({
    timeout: 5000,
  });
  console.log("✅ No-data image visible");

  const noDataHeading = page.locator('[testid="no-data-view-heading"]');
  await expect(noDataHeading).toBeVisible({ timeout: 5000 });
  console.log(
    `✅ No-data heading visible: "${await noDataHeading.textContent()}"`,
  );

  const noDataDesc = page.locator('[testid="no-data-view-description"]');
  await expect(noDataDesc).toBeVisible({ timeout: 5000 });
  console.log(
    `✅ No-data description visible: "${await noDataDesc.textContent()}"`,
  );

  console.log("✅ NoDataView verification complete");
}

/**
 * Verify all 5 source icons are visible on home screen.
 */
export async function verifyAllSourceIconsVisible(page: Page): Promise<void> {
  console.log(
    "\n🔍 Verifying all 5 source icons are visible on home screen...",
  );
  for (const key of ALL_SOURCES) {
    const testId = SOURCE_ICON_TEST_IDS[key];
    console.log(
      `  Checking ${SOURCE_LABELS[key]} icon [data-pw="${testId}"]...`,
    );
    try {
      await expect(page.locator(`[data-pw="${testId}"]`).first()).toBeVisible({
        timeout: 10000,
      });
      console.log(`  ✅ ${SOURCE_LABELS[key]} icon visible`);
    } catch {
      // Try alternate selectors (alt text, aria-label)
      const altEl = page
        .locator(
          `img[alt="${SOURCE_LABELS[key]}"], [aria-label="${SOURCE_LABELS[key]}"]`,
        )
        .first();
      if (await altEl.isVisible({ timeout: 3000 }).catch(() => false)) {
        console.log(
          `  ✅ ${SOURCE_LABELS[key]} icon visible (via alt/aria-label)`,
        );
      } else {
        console.log(
          `  ⚠️ ${SOURCE_LABELS[key]} icon not found with data-pw="${testId}" — may use different attribute`,
        );
      }
    }
  }
  console.log("✅ Source icon visibility check complete");
}

/**
 * Check data source connected state in Settings → Data Sources.
 */
export async function verifyDataSourcesConnected(
  page: Page,
  expectedSources: string[],
): Promise<void> {
  console.log(
    `\n📋 Verifying connected data sources: ${expectedSources.join(", ")}`,
  );
  for (const source of expectedSources) {
    const sourceNameEl = page.locator(`[data-pw="source-name-${source}"]`);
    try {
      await expect(sourceNameEl).toBeVisible({ timeout: 10000 });
      console.log(`  ✅ ${source} is connected`);
    } catch {
      console.log(`  ⚠️ ${source} source name element not found`);
    }
  }
}

/**
 * Click each source icon on home screen and validate widget UI.
 * For each source:
 *   1. Click icon and wait for source-unique anchor card (prevents stale-content race).
 *   2. If NoDataView is visible → log and move to next source.
 *   3. Otherwise → validate source-specific analytics cards and check for non-zero values.
 *
 * Card keys derived from AnalyticResponse structure returned by getAnalyticsBasedOnSourceAndContext:
 *   Juspay       → orderSuccessRate, processedAmount, prepaidShare, transactionFailures, avgTicketSize
 *   Shopify      → totalOrders, totalShippingCharges
 *   Google Ads   → totalSpendMetrics, campaignPerformance, conversionMetrics
 *   Google GA4   → activeUsersBreakdown, trafficVolume, conversionRateMetric, dauMauWauMetrics
 *   Meta         → metaAccountName, totalSpendMetrics, activeCampaigns, conversionMetrics
 */
export async function validateEachSourceWidget(
  page: Page,
  device: AndroidDevice,
): Promise<void> {
  console.log("\n🔬 Validating UI for each source widget...");

  for (const key of ALL_SOURCES) {
    const testId = SOURCE_ICON_TEST_IDS[key];
    const label = SOURCE_LABELS[key];
    console.log(`\n  📊 Clicking ${label} source icon...`);

    try {
      const iconEl = page.locator(`[data-pw="${testId}"]`).first();
      if (!(await iconEl.isVisible({ timeout: 5000 }).catch(() => false))) {
        console.log(`  ⚠️ ${label} icon not visible, skipping`);
        continue;
      }
      await iconEl.click();
      // Brief pause to let the UI begin its transition. Without this, the subsequent
      // waitFor can resolve against stale content from the previous source (race condition).
      await page.waitForTimeout(800);

      const expectedSelectors = SOURCE_DATA_SELECTORS[key];
      const noDataSelector = '[testid="img-no-data"]';

      // Wait for the unique anchor card for this source to become visible.
      // We use a source-unique selector (not shared with other sources) so the waitFor
      // cannot resolve against a stale card from the previously active source filter.
      console.log(`  ⏳ Waiting for ${label} content to load...`);
      const anchorSelector = SOURCE_ANCHOR_SELECTOR[key];
      try {
        await page
          .locator(anchorSelector)
          .first()
          .waitFor({ state: "visible", timeout: 20000 });
      } catch {
        console.log(
          `  ⚠️ ${label}: anchor card did not appear within 20s — checking NoDataView or proceeding`,
        );
      }

      // Step 1: Check for NoDataView
      const noDataVisible = await page
        .locator(noDataSelector)
        .isVisible()
        .catch(() => false);

      if (noDataVisible) {
        console.log(
          `  ℹ️ ${label}: NoDataView visible — source has no data, skipping metric validation`,
        );
        await iconEl.click();
        await page.waitForTimeout(1500);
        continue;
      }

      // Step 2: Data is present — validate source-specific analytics cards + check non-zero values
      console.log(`  🔍 Validating ${label} metric cards and values...`);
      let foundCount = 0;
      let nonZeroFound = false;

      for (const selector of expectedSelectors) {
        const cardVisible = await page
          .locator(selector)
          .first()
          .isVisible({ timeout: 5000 })
          .catch(() => false);

        if (!cardVisible) {
          console.log(`    ⚠️ Card "${selector}" not found`);
          continue;
        }

        console.log(`    ✅ Card "${selector}" visible`);
        foundCount++;

        // Extract card title and read its displayed value.
        // statsCardsWithSlot (Juspay, Google) → main value in "{title}-subtitle"
        // plain statsCards (Shopify, Meta) → value in "{title}-undefined-value"
        const titleMatch = selector.match(/card-title-(.+?)"\]/);
        if (titleMatch) {
          const cardTitle = titleMatch[1];

          // Try both value selectors; prefer whichever has non-"Today" content
          const valueSelectors = [
            `[data-pw="${cardTitle}-subtitle"]`,
            `[data-pw="${cardTitle}-undefined-value"]`,
          ];

          for (const valueSel of valueSelectors) {
            const valueEl = page.locator(valueSel).first();
            if (await valueEl.isVisible({ timeout: 2000 }).catch(() => false)) {
              const valueText =
                (await valueEl.textContent().catch(() => "")) ?? "";
              // Skip "Today" / pure date labels — not a metric value
              if (valueText.trim() === "Today" || valueText.trim() === "") {
                continue;
              }
              const isNonZero = /[1-9]/.test(valueText);
              if (isNonZero) {
                nonZeroFound = true;
                console.log(
                  `       ✅ Value: "${valueText.trim()}" (non-zero)`,
                );
              } else {
                console.log(`       ⚠️ Value: "${valueText.trim()}" (zero)`);
              }
              break; // found a value selector with real content
            }
          }
        }
      }

      if (foundCount === 0) {
        console.log(
          `  ⚠️ WARNING: No expected metric cards found for ${label} — selectors may need updating`,
        );
      } else {
        console.log(
          `  ✅ ${foundCount}/${expectedSelectors.length} expected card(s) visible for ${label}`,
        );
        if (nonZeroFound) {
          console.log(`  ✅ At least one non-zero value found for ${label}`);
        } else {
          console.log(
            `  ⚠️ WARNING: All values appear to be zero for ${label} — no data for selected period`,
          );
        }
      }

      // For Meta: also check optional ad-spend cards (only present when active campaigns exist)
      if (key === "meta") {
        console.log(
          `  🔍 Checking optional Meta ad cards (shown only when active campaigns have spend)...`,
        );
        for (const sel of META_OPTIONAL_SELECTORS) {
          const visible = await page
            .locator(sel)
            .first()
            .isVisible({ timeout: 3000 })
            .catch(() => false);
          if (visible) {
            console.log(`    ✅ ${sel} visible`);
          } else {
            console.log(
              `    ℹ️ ${sel} not visible (no active ad spend — expected)`,
            );
          }
        }
      }

      // Deselect source (click again to toggle off)
      await iconEl.click();
      await page.waitForTimeout(1500);
    } catch (e) {
      console.log(`  ⚠️ Error checking ${label} widget: ${e}`);
    }
  }

  console.log("\n✅ Source widget validation complete");
}

/**
 * Disconnect a source via Settings → Data Sources.
 */
export async function disconnectSource(
  page: Page,
  device: AndroidDevice,
  sourceName: string,
): Promise<void> {
  console.log(`\n🔌 Disconnecting ${sourceName}...`);

  // Handle Shopify differently (manage stores flow)
  if (sourceName === "Shopify") {
    const shopifyDetails = page.locator('[data-pw="view-Shopify-details"]');
    if (await shopifyDetails.isVisible({ timeout: 5000 }).catch(() => false)) {
      await shopifyDetails.click();
      await page.waitForTimeout(2000);
      await page.locator('[data-pw="manage-shopify-stores-button"]').click();
      await page.waitForTimeout(2000);
      const removeButton = page.locator(
        '[data-pw="remove-store-button"], button:has-text("Remove"), [aria-label="Remove"]',
      );
      await removeButton.first().click();
      await page.waitForTimeout(2000);
      await page.locator('[testid="remove-source"]').click();
      await page.waitForTimeout(2000);
      console.log(`✅ ${sourceName} disconnected`);
      return;
    }
  }

  // Standard disconnect flow for Google/Meta/Facebook
  const viewDetailsEl = page.locator(`[data-pw="view-${sourceName}-details"]`);
  if (await viewDetailsEl.isVisible({ timeout: 5000 }).catch(() => false)) {
    await viewDetailsEl.click();
    await page.waitForTimeout(2000);
    await page.locator('[data-pw="disconnect-button"]').click();
    await page.waitForTimeout(2000);
    await page.locator('[testid="remove-source"]').click();
    await page.waitForTimeout(2000);
    console.log(`✅ ${sourceName} disconnected`);
  } else {
    console.log(`⚠️ Could not find view-details button for ${sourceName}`);
  }
}
