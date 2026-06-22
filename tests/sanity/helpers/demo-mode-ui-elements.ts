/**
 * Demo Mode UI Elements
 * Centralized UI selectors and validation helpers for Demo Mode
 * This is for LOGGED OUT state (before login / after logout)
 * When logged in with demo mode toggle - use Acme store validation instead
 */

import { Page, expect } from "@playwright/test";
import {
  expectVisible,
  expectText,
  expectNotVisible,
  expectContains,
  expectTextInDOM,
} from "./ios-safe-expect.js";

export type DemoModeElement = {
  testId: string;
  text?: string;
};

export type DetailedCardBreakdown = {
  heading: string;
  headingTestId: string;
  valueTestId: string;
  metricTestId: string;
  expectedValue?: string;
  expectedMetric?: string;
};

export type DetailedMetricCard = {
  title: string;
  titleTestId: string;
  subtitleTestId: string;
  breakdowns: DetailedCardBreakdown[];
};

export type ChartSource = {
  name: string;
  percentage: string;
};

// Input element is just a testId string now
export type DemoModeInputElement = string;

export type SimpleMetricCard = {
  title: string;
  titleTestId: string;
  valueTestId: string;
  metricTestId: string;
};

// Greeting elements
export const DEMO_MODE_GREETING_ELEMENTS: DemoModeElement[] = [
  { testId: "greet-hi", text: "Hey there!" },
  { testId: "greeting-text-with-shop-name", text: "How can I help you today?" },
];

// Demo mode specific elements (login section)
export const DEMO_MODE_ELEMENTS: DemoModeElement[] = [
  { testId: "login-button" },
  { testId: "login-title", text: "Log in now!" },
  { testId: "login-subtitle", text: "Connect to your real data" },
  { testId: "shopify-demo-logo" },
  { testId: "meta-demo-logo" },
  { testId: "google-demo-logo" },
  { testId: "juspay-demo-logo" },
];

// Expected metric titles in demo mode
export const DEMO_MODE_METRICS = [
  "Gross Sales",
  "Conversion Rate",
  "Ads spend - Meta Ads",
  "Ads spend - Google Ads",
  "Total Users",
];

// Detailed metric card configuration (Gross Sales with breakdowns)
export const DEMO_MODE_DETAILED_CARD_GROSS_SALES: DetailedMetricCard = {
  title: "Gross Sales",
  titleTestId: "card-title-Gross Sales",
  subtitleTestId: "Gross Sales-subtitle",
  breakdowns: [
    {
      heading: "ORDERS",
      headingTestId: "Gross Sales-ORDERS",
      valueTestId: "Gross Sales-ORDERS-value",
      metricTestId: "Gross Sales-ORDERS-metric",
    },
    {
      heading: "AOV",
      headingTestId: "Gross Sales-AOV",
      valueTestId: "Gross Sales-AOV-value",
      metricTestId: "Gross Sales-AOV-metric",
    },
  ],
};

// Detailed metric card configuration (Conversion Rate with breakdowns)
export const DEMO_MODE_DETAILED_CARD_CONVERSION_RATE: DetailedMetricCard = {
  title: "Conversion Rate",
  titleTestId: "card-title-Conversion Rate",
  subtitleTestId: "Conversion Rate-subtitle",
  breakdowns: [
    {
      heading: "SESSIONS",
      headingTestId: "Conversion Rate-SESSIONS",
      valueTestId: "Conversion Rate-SESSIONS-value",
      metricTestId: "Conversion Rate-SESSIONS-metric",
    },
    {
      heading: "TIME",
      headingTestId: "Conversion Rate-TIME",
      valueTestId: "Conversion Rate-TIME-value",
      metricTestId: "Conversion Rate-TIME-metric",
    },
  ],
};

// Detailed metric card configuration (Ads spend - Meta Ads with breakdowns)
export const DEMO_MODE_DETAILED_CARD_META_ADS: DetailedMetricCard = {
  title: "Ads spend - Meta Ads",
  titleTestId: "card-title-Ads spend - Meta Ads",
  subtitleTestId: "Ads spend - Meta Ads-subtitle",
  breakdowns: [
    {
      heading: "ORDERS",
      headingTestId: "Ads spend - Meta Ads-ORDERS",
      valueTestId: "Ads spend - Meta Ads-ORDERS-value",
      metricTestId: "Ads spend - Meta Ads-ORDERS-metric",
    },
    {
      heading: "AOV",
      headingTestId: "Ads spend - Meta Ads-AOV",
      valueTestId: "Ads spend - Meta Ads-AOV-value",
      metricTestId: "Ads spend - Meta Ads-AOV-metric",
    },
    {
      heading: "ROAS",
      headingTestId: "Ads spend - Meta Ads-ROAS",
      valueTestId: "Ads spend - Meta Ads-ROAS-value",
      metricTestId: "Ads spend - Meta Ads-ROAS-metric",
    },
  ],
};

// Detailed metric card configuration (Ads spend - Google Ads with breakdowns)
export const DEMO_MODE_DETAILED_CARD_GOOGLE_ADS: DetailedMetricCard = {
  title: "Ads spend - Google Ads",
  titleTestId: "card-title-Ads spend - Google Ads",
  subtitleTestId: "Ads spend - Google Ads-subtitle",
  breakdowns: [
    {
      heading: "ORDERS",
      headingTestId: "Ads spend - Google Ads-ORDERS",
      valueTestId: "Ads spend - Google Ads-ORDERS-value",
      metricTestId: "Ads spend - Google Ads-ORDERS-metric",
    },
    {
      heading: "AOV",
      headingTestId: "Ads spend - Google Ads-AOV",
      valueTestId: "Ads spend - Google Ads-AOV-value",
      metricTestId: "Ads spend - Google Ads-AOV-metric",
    },
    {
      heading: "ROAS",
      headingTestId: "Ads spend - Google Ads-ROAS",
      valueTestId: "Ads spend - Google Ads-ROAS-value",
      metricTestId: "Ads spend - Google Ads-ROAS-metric",
    },
  ],
};

// Detailed metric card configuration (Total Users with breakdowns)
export const DEMO_MODE_DETAILED_CARD_TOTAL_USERS: DetailedMetricCard = {
  title: "Total Users",
  titleTestId: "card-title-Total Users",
  subtitleTestId: "Total Users-subtitle",
  breakdowns: [
    {
      heading: "NEW USERS",
      headingTestId: "Total Users-NEW USERS",
      valueTestId: "Total Users-NEW USERS-value",
      metricTestId: "Total Users-NEW USERS-metric",
    },
    {
      heading: "BOUNCE RATE",
      headingTestId: "Total Users-BOUNCE RATE",
      valueTestId: "Total Users-BOUNCE RATE-value",
      metricTestId: "Total Users-BOUNCE RATE-metric",
    },
  ],
};

// All detailed cards array
export const DEMO_MODE_DETAILED_CARDS: DetailedMetricCard[] = [
  DEMO_MODE_DETAILED_CARD_GROSS_SALES,
  DEMO_MODE_DETAILED_CARD_CONVERSION_RATE,
  DEMO_MODE_DETAILED_CARD_META_ADS,
  DEMO_MODE_DETAILED_CARD_GOOGLE_ADS,
  DEMO_MODE_DETAILED_CARD_TOTAL_USERS,
];

// Input elements (testIds only)
export const DEMO_MODE_INPUT_ELEMENTS: DemoModeInputElement[] = [
  "ask-follow-up-questions",
  "upload-image",
  "use-microphone",
  "Interactive Voice",
];

// Chart legend config type for inline legends
export type ChartLegendConfig = {
  cardTitle: string;
  sources: string[];
};

// Chart legend sources for each card - New UI (February 2026)
export const DEMO_MODE_CHART_LEGENDS: ChartLegendConfig[] = [
  {
    cardTitle: "Gross Sales",
    sources: ["Online Store", "Draft Orders", "Point of Sale"],
  },
  {
    cardTitle: "Ads spend - Meta Ads",
    sources: ["Retargeting", "Advantage+", "Lookalike"],
  },
  {
    cardTitle: "Ads spend - Google Ads",
    sources: ["Search - Brand", "Shopping", "Search - Generic"],
  },
  {
    cardTitle: "Total Users",
    sources: ["Organic", "Google", "Facebook"],
  },
];

/**
 * Validate greeting elements (Hey there! + How can I help you today?)
 */
export async function validateGreetingElements(page: any): Promise<void> {
  console.log("Validating greeting elements...");

  for (const { testId, text } of DEMO_MODE_GREETING_ELEMENTS) {
    await expectVisible(page, `[data-pw="${testId}"]`);
    if (text) await expectText(page, `[data-pw="${testId}"]`, text);
    console.log(`    ✅ ${testId}${text ? `: "${text}"` : ""}`);
  }
}

/**
 * Validate demo mode login section elements (login button, title, subtitle, logos)
 */
export async function validateDemoModeLoginElements(page: any): Promise<void> {
  console.log("Validating demo mode login elements...");

  for (const { testId, text } of DEMO_MODE_ELEMENTS) {
    await expectVisible(page, `[data-pw="${testId}"]`, 1);
    if (text) await expectText(page, `[data-pw="${testId}"]`, text, 1);
    console.log(`    ✅ ${testId}${text ? `: "${text}"` : ""}`);
  }
}

/**
 * Validate sample data warning and Get Started button
 */
export async function validateSampleDataAndGetStarted(
  page: any,
): Promise<void> {
  // Sample data warning — on iOS innerText can return "" for this element,
  // so we check the text exists anywhere inside the container instead.
  await expectTextInDOM(page, "Showing sample data");
  console.log("✅ sample-data-text-span");

  // Get Started button
  await expectVisible(page, '[data-pw="sample-data-text"]');
  console.log("✅ Sample data container");
}

/**
 * Validate input elements (Ask AI, Upload image, Microphone, Interactive Voice)
 */
export async function validateInputElements(page: any): Promise<void> {
  console.log("    Validating input elements...");

  for (const testId of DEMO_MODE_INPUT_ELEMENTS) {
    await expectVisible(page, `[data-pw="${testId}"]`);
    console.log(`      ✅ ${testId}`);
  }

  console.log(
    `    ✅ All ${DEMO_MODE_INPUT_ELEMENTS.length} input elements visible`,
  );
}

/**
 * Validate detailed metric card with breakdowns (e.g., Gross Sales card)
 */
export async function validateDetailedMetricCard(
  page: any,
  card: DetailedMetricCard,
): Promise<void> {
  console.log(`    Validating detailed card: ${card.title}...`);

  // Validate main container
  await expectVisible(page, `[data-pw="${card.title}-main-container"]`);

  // Validate card title
  await expectVisible(page, `[data-pw="${card.titleTestId}"]`);
  await expectText(page, `[data-pw="${card.titleTestId}"]`, card.title);
  console.log(`      ✅ Card title: ${card.title}`);

  // Validate subtitle (main value)
  await expectVisible(page, `[data-pw="${card.subtitleTestId}"]`);
  const subtitleValue = await page
    .locator(`[data-pw="${card.subtitleTestId}"]`)
    .textContent();
  console.log(`      ✅ Card subtitle value: ${subtitleValue}`);

  // Validate breakdowns
  for (const breakdown of card.breakdowns) {
    // Validate heading
    await expectVisible(page, `[data-pw="${breakdown.headingTestId}"]`);
    await expectText(
      page,
      `[data-pw="${breakdown.headingTestId}"]`,
      breakdown.heading,
    );

    // Validate value
    await expectVisible(page, `[data-pw="${breakdown.valueTestId}"]`);
    const value = await page
      .locator(`[data-pw="${breakdown.valueTestId}"]`)
      .textContent();

    // Validate metric
    await expectVisible(page, `[data-pw="${breakdown.metricTestId}"]`);
    const metric = await page
      .locator(`[data-pw="${breakdown.metricTestId}"]`)
      .textContent();

    console.log(`      ✅ ${breakdown.heading}: ${value} (${metric})`);
  }
}

/**
 * Validate source chart legend items inline in cards
 */
export async function validateSourceChartLegends(page: any): Promise<void> {
  console.log("\n  📊 Validating source chart legends...");

  for (const legend of DEMO_MODE_CHART_LEGENDS) {
    console.log(`    📈 ${legend.cardTitle} chart legends:`);

    // Find the card container
    const cardContainer = page.locator(
      `[data-pw="${legend.cardTitle}-main-container"]`,
    );
    const isCardVisible = await cardContainer.isVisible().catch(() => false);

    if (!isCardVisible) {
      throw new Error(`      ⚠️ Card not visible, skipping legend validation`);
    }

    // Validate each source in the legend
    for (const source of legend.sources) {
      // Legend sources are displayed as text within the card — use evaluate for iOS compatibility
      const isVisible = (await (page as any).evaluate(
        ({ cardSel, src }: { cardSel: string; src: string }) => {
          const card = document.querySelector(cardSel) as
            | HTMLElement
            | undefined;
          if (!card) return false;
          return Array.from(card.querySelectorAll("*")).some(
            (e) =>
              ((e as HTMLElement).innerText || e.textContent || "").trim() ===
              src,
          );
        },
        {
          cardSel: `[data-pw="${legend.cardTitle}-main-container"]`,
          src: source,
        },
      )) as boolean;

      if (isVisible) {
        console.log(`      ✅ ${source}`);
      } else {
        throw new Error(`      ⚠️ ${source} - not found`);
      }
    }
  }

  console.log("  ✅ Source chart legend validation complete");
}

/**
 * Validate demo mode metrics (card titles)
 * @param detailed - If true, also validates all detailed cards, simple cards, and input elements
 */
export async function validateDemoModeMetrics(
  page: any,
  detailed: boolean = false,
): Promise<void> {
  console.log("\n  📊 Validating demo mode metrics...");

  for (const metric of DEMO_MODE_METRICS) {
    await expectTextInDOM(page, metric);
    console.log(`✅ Metric visible: ${metric}`);
  }

  console.log(`  📈 All ${DEMO_MODE_METRICS.length} metrics validated`);

  // Validate detailed cards with breakdowns if requested
  if (detailed) {
    console.log("\n  📊 Validating detailed metric card breakdowns...");
    for (const card of DEMO_MODE_DETAILED_CARDS) {
      await validateDetailedMetricCard(page, card);
    }

    // Validate source chart legends (inline in cards)
    await validateSourceChartLegends(page);

    // Validate input elements
    console.log("\n  📊 Validating input elements...");
    await validateInputElements(page);
  }
}

/**
 * Validate store name in demo mode
 */
export async function validateStoreName(
  page: any,
  storeName: string,
): Promise<void> {
  await expectTextInDOM(page, storeName);
  console.log(`✅ Store "${storeName}" confirmed in UI`);
}

/**
 * Comprehensive demo mode UI validation
 * Validates all demo mode specific elements including detailed cards, simple cards, and input elements
 */
export async function validateDemoModeUI(
  page: any,
  storeName?: string,
): Promise<void> {
  console.log(
    `\n📋 DEMO MODE UI VALIDATION${storeName ? ` - ${storeName}` : ""} (DETAILED)`,
  );
  console.log("=".repeat(50));

  // 1. Greeting elements (Hey there! + How can I help you today?)
  await validateGreetingElements(page);

  // 2. Sample data warning + Get Started button
  await validateSampleDataAndGetStarted(page);

  // 3. Demo mode login elements (login button, title, subtitle, logos)
  await validateDemoModeLoginElements(page);

  // 4. Metrics validation (with detailed validation)
  await validateDemoModeMetrics(page, true);

  // 5. Store name validation (if provided)
  if (storeName) {
    await validateStoreName(page, storeName);
  }

  // Summary
  console.log("\n" + "=".repeat(50));
  console.log("✅ All demo mode validations passed!");
  console.log("=".repeat(50));
}

/**
 * Validate essential demo mode UI elements (for quick cross-check)
 */
export async function validateEssentialDemoModeUI(page: any): Promise<void> {
  console.log("\n🔍 VALIDATING ESSENTIAL DEMO MODE UI");
  console.log("-".repeat(50));

  // 1. Sample data warning + Get Started button
  await validateSampleDataAndGetStarted(page);

  // 2. Greeting elements
  await validateGreetingElements(page);

  // 3. Demo mode login elements (login button, title, subtitle, logos)
  await validateDemoModeLoginElements(page);

  // Summary
  console.log("\n" + "-".repeat(50));
  console.log("📊 Essential Demo UI Check: All validations passed");
  console.log("-".repeat(50));
}

/**
 * Opens the vibe selection modal from demo mode login screen
 */
export async function openVibeModalDemoMode(page: any): Promise<void> {
  console.log("\n🎨 Opening Vibe modal in demo mode...");

  await page.locator('[data-pw="v2-merchant-initial"]').click();
  await expectText(page, '[data-pw="login-title"]', "Log in now!");
  await expectText(
    page,
    '[data-pw="login-subtitle"]',
    "Connect to your real data",
  );
  await expectVisible(page, '[data-pw="login-button"]');

  // todo:-
  // 1. login via sidetab abd verify the login flow
  // 2. verify google login flow in login popup model

  await expectText(page, '[data-pw="misc"]', "APP");
  await expectVisible(page, '[data-pw="vibe-icon"]');
  await expectVisible(page, '[data-pw="vibe-value"]');
  await expectVisible(page, '[data-pw="open-vibe-list"]');

  // Look for vibe/theme selector in demo mode (might be in login section)
  const vibeLabel = page.locator('[data-pw="vibe-label"]');

  if (await vibeLabel.isVisible()) {
    await vibeLabel.click();
    await page.waitForTimeout(500);
    console.log("✅ Clicked vibe setting in demo mode");
  } else {
    // Fallback: find button by text via evaluate (getByRole not available on iOS proxy)
    await (page as any).evaluate(() => {
      const btn = Array.from(document.querySelectorAll("button")).find((b) =>
        /^Vibe /i.test(b.innerText || b.textContent || ""),
      );
      (btn as HTMLButtonElement | undefined)?.click();
    });
    await page.waitForTimeout(500);
    console.log("✅ Clicked vibe setting (evaluate fallback) in demo mode");
  }

  // Verify modal opened
  await expectVisible(page, '[data-pw="vibes-list"]');
  console.log("✅ Vibe modal opened");
}

/**
 * Selects a theme option in demo mode vibe modal
 */
export async function selectThemeOptionDemoMode(
  page: any,
  theme: "classy" | "breezy",
): Promise<void> {
  console.log(`\n🎯 Selecting ${theme} theme in demo mode...`);

  const themeOption = page.locator(`[data-pw="vibe-option-${theme}"]`);

  await expectVisible(page, `[data-pw="vibe-option-${theme}"]`);
  await themeOption.click();
  await page.waitForTimeout(300);
  console.log(`✅ Clicked ${theme} option`);

  // Verify the selected theme is now checked (via aria-checked, not input.checked)
  await page.waitForFunction(
    (sel: string) => {
      const el = document.querySelector(sel) as HTMLElement | null;
      return el ? el.getAttribute("aria-checked") === "true" : false;
    },
    `[data-pw="vibe-option-${theme}"]`,
    { timeout: 15000 },
  );

  // Click select vibe button (now enabled)
  const selectVibeBtn = page.locator('[data-pw="select-vibe-button"]');
  await expectVisible(page, '[data-pw="select-vibe-button"]');
  await selectVibeBtn.click();
  console.log("✅ Clicked select vibe button");

  // Wait for theme to apply in demo mode
  await page.waitForTimeout(1500);
}

/**
 * Verifies Classy (V1) theme UI is active in demo mode
 */
export async function verifyClassyThemeUIDemoMode(page: any): Promise<void> {
  console.log("\n🔍 Verifying Classy (V1) theme UI in demo mode...");

  // Check for V1-specific elements in demo mode
  // Check if settings back button exists (we're still in settings)
  const settingsBack = page.locator('[data-pw="settings-back-button"]');
  const isInSettings = await settingsBack.isVisible().catch(() => false);

  if (isInSettings) {
    console.log("  🔙 Closing settings first...");
    await settingsBack.click();
    await page.waitForTimeout(500);
  } else {
    console.log("  ℹ️  Already on home screen, skipping settings close");
  }
  await expectVisible(page, '[data-pw="Gross Sales-main-container"]');
  console.log(
    "✅ Classy UI confirmed in demo mode - Gross Sales-main-container visible",
  );
}

/**
 * Verifies Breezy (V2) theme UI is active in demo mode
 */
export async function verifyBreezyThemeUIDemoMode(page: any): Promise<void> {
  console.log("\n🔍 Verifying Breezy (V2) theme UI in demo mode...");

  await page.locator('[data-pw="settings-back-button"]').first().click();
  // Check for V2-specific elements in demo mode
  await expectVisible(page, '[data-pw="v2-dandelion-wrapper"]');
  console.log(
    "✅ Breezy UI confirmed in demo mode - v2-dandelion-wrapper visible",
  );
}

/**
 * Complete theme validation flow in demo mode: Classy → Breezy → Classy
 * Can be called after logout to verify theme switching works in logged-out state
 */
export async function validateThemeSwitchingDemoMode(page: any): Promise<void> {
  console.log("\n" + "=".repeat(60));
  console.log("🎨 THEME SWITCHING VALIDATION (DEMO MODE)");
  console.log("=".repeat(60));

  // Step 1: Open vibe modal in demo mode
  await openVibeModalDemoMode(page);

  // Step 2: Check if Classy is already selected (default)
  const selectVibeBtn = page.locator('[data-pw="select-vibe-button"]');
  const isButtonDisabled = await selectVibeBtn.isDisabled();

  if (isButtonDisabled) {
    // Classy already selected, just close modal
    console.log("✅ Classy theme already active (default)");
    await page.locator('[data-pw="close-vibe-selector"]').click();
    await page.waitForTimeout(500);
  } else {
    // Different theme selected, switch to Classy
    await selectThemeOptionDemoMode(page, "classy");
  }

  // Step 3: Verify Classy UI in demo mode
  await verifyClassyThemeUIDemoMode(page);

  // Step 4: Reopen vibe modal for Breezy test
  await openVibeModalDemoMode(page);

  // Step 5: Switch to Breezy
  await selectThemeOptionDemoMode(page, "breezy");

  // Step 6: Verify Breezy UI in demo mode
  await verifyBreezyThemeUIDemoMode(page);

  // Final step: Switch back to Classy
  console.log("\n🔄 Switching back to Classy theme in demo mode...");
  await openVibeModalDemoMode(page);
  await selectThemeOptionDemoMode(page, "classy");
  await verifyClassyThemeUIDemoMode(page);
  console.log("✅ Successfully switched back to Classy");

  // Summary
  console.log("\n" + "=".repeat(60));
  console.log("📊 Theme Validation in Demo Mode complete");
  console.log("=".repeat(60) + "\n");
}
