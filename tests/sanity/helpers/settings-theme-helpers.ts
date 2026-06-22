/**
 * Settings & Theme Validation Helper
 * Validates settings UI elements and theme switching
 */

import { Page, expect } from "@playwright/test";
import {
  expectVisible,
  expectDisabled,
  expectChecked,
  expectNotChecked,
  expectTextInDOM,
} from "./ios-safe-expect.js";
import { clickElement } from "../../utils/element-helpers.js";

/**
 * Main function: Validates settings UI and theme switching
 * Call this after opening settings in the sanity flow
 */
export async function validateSettingsAndTheme(page: Page): Promise<void> {
  console.log("\n" + "=".repeat(60));
  console.log("⚙️  SETTINGS UI & THEME VALIDATION");
  console.log("=".repeat(60));

  // Step 1: Validate Settings UI Elements
  await validateSettingsUI(page);

  // Step 2: Check if theme validation is available
  const hasVibeSetting = await checkVibeSettingAvailable(page);

  if (hasVibeSetting) {
    // Step 3: Run theme switching validation
    await validateThemeSwitching(page);
  } else {
    console.log("\nℹ️  Theme validation skipped - Vibe setting not available");
  }

  console.log("\n" + "=".repeat(60));
  console.log("✅ SETTINGS & THEME VALIDATION COMPLETE");
  console.log("=".repeat(60) + "\n");
}

/**
 * Validates all settings UI elements
 */
async function validateSettingsUI(page: Page): Promise<void> {
  console.log("\n📋 Validating Settings UI Elements...");

  // Settings Header
  await expectVisible(page, '[data-pw="settings"]');
  console.log("  ✅ Settings header");

  // Demo Mode
  await expectVisible(page, '[data-pw="demo-mode"]');
  console.log("  ✅ Demo mode label");

  await expectVisible(page, '[data-pw="demo-toggle"]');
  console.log("  ✅ Demo toggle");

  // Account
  await expectVisible(page, '[data-pw="account"]');
  console.log("  ✅ Account section");

  // Data Sources
  await expectVisible(page, '[data-pw="data-source-icon"]');
  console.log("  ✅ data-source-icon");

  await expectVisible(page, '[data-pw="data-source"]');
  console.log("  ✅ data-source");

  // Profile
  await expectVisible(page, '[data-pw="profile"]');
  console.log("  ✅ profile");

  await expectVisible(page, '[data-pw="email-icon"]');
  console.log("  ✅ email-icon");

  await expectVisible(page, '[data-pw="email-id"]');
  console.log("  ✅ email-id");

  console.log("\n  📊 Settings UI validation complete");
}

/**
 * Checks if vibe/theme setting is available
 */
async function checkVibeSettingAvailable(page: Page): Promise<boolean> {
  const vibeLabel = page.locator('[data-pw="vibe-label"]');
  if (await vibeLabel.isVisible()) {
    console.log("\n✅ Vibe setting found - Theme validation will run");
    return true;
  }
  return false;
}

/**
 * Validates theme switching: ensures Classy and Breezy can both be selected.
 * Detects current theme first and switches accordingly.
 */
async function validateThemeSwitching(page: Page): Promise<void> {
  console.log("\n🎨 Theme Switching Validation...");

  // Step 1: Open vibe modal and detect current theme
  await openVibeModal(page);

  const classyChecked = await (page as any).evaluate(() => {
    const el = document.querySelector(
      '[data-pw="vibe-option-classy"]',
    ) as HTMLElement | null;
    return el ? el.getAttribute("aria-checked") === "true" : false;
  });

  console.log(`  ℹ️ Current theme: ${classyChecked ? "Classy" : "Breezy"}`);

  if (classyChecked) {
    // Currently Classy — verify it, then switch to Breezy
    await expectDisabled(page, '[data-pw="select-vibe-button"]');
    await expectVisible(page, '[data-pw="vibe-option-classy"]');
    await page.locator('[data-pw="close-vibe-selector"]').click();

    await verifyClassyUI(page);

    await reopenSettingsV1Flow(page);
    await openVibeModal(page);
    await expectDisabled(page, '[data-pw="select-vibe-button"]');
    await selectTheme(page, "breezy");
    await verifyBreezyUI(page);
  } else {
    // Currently Breezy — verify it, then switch to Classy
    await expectDisabled(page, '[data-pw="select-vibe-button"]');
    await expectVisible(page, '[data-pw="vibe-option-breezy"]');
    await page.locator('[data-pw="close-vibe-selector"]').click();

    await verifyBreezyUI(page);

    await reopenSettingsV1Flow(page);
    await openVibeModal(page);
    await expectDisabled(page, '[data-pw="select-vibe-button"]');
    await selectTheme(page, "classy");
    await verifyClassyUI(page);
  }

  console.log("\n  📊 Theme Validation complete");
}

/**
 * Opens vibe selection modal
 */
async function openVibeModal(page: Page): Promise<boolean> {
  const vibeLabel = page.locator('[data-pw="vibe-label"]');
  if (await vibeLabel.isVisible()) {
    await vibeLabel.click();
  } else {
    // Fallback: find Vibe button via evaluate (getByRole not available on iOS proxy)
    await (page as any).evaluate(() => {
      const btn = Array.from(document.querySelectorAll("button")).find((b) =>
        /^Vibe /i.test(b.innerText || b.textContent || ""),
      );
      (btn as HTMLButtonElement | undefined)?.click();
    });
  }

  await page.waitForTimeout(1000);

  await expectVisible(page, '[data-pw="vibes-list"]');
  console.log("  ✅ Vibe modal opened");
  return true;
}

/**
 * Selects a theme (classy or breezy)
 */
async function selectTheme(
  page: Page,
  theme: "classy" | "breezy",
): Promise<void> {
  const otherTheme = theme === "classy" ? "breezy" : "classy";
  const radioSelector = `[data-pw="vibe-option-${theme}"] input[type="radio"]`;
  await expectVisible(page, `[data-pw="vibe-option-${theme}"]`);
  // Radio inputs are often visually hidden via CSS — click via JS to bypass displayedness check
  await (page as any).evaluate((sel: string) => {
    (document.querySelector(sel) as HTMLElement)?.click();
  }, radioSelector);
  await page.waitForTimeout(300);
  // Verify the other theme is no longer selected (via aria-checked, not input.checked)
  const otherStillChecked = await (page as any).evaluate((sel: string) => {
    const el = document.querySelector(sel) as HTMLElement | null;
    return el ? el.getAttribute("aria-checked") === "true" : true;
  }, `[data-pw="vibe-option-${otherTheme}"]`);
  if (otherStillChecked) {
    throw new Error(
      `${otherTheme} theme still selected after choosing ${theme}`,
    );
  }

  await clickElement(page, '[data-pw="select-vibe-button"]');
  await page.waitForTimeout(1500);

  console.log(`  ✅ Switched to ${theme} theme`);
}

/**
 * Verifies Classy (V1) UI is active
 */
async function verifyClassyUI(page: Page): Promise<void> {
  await page.locator('[data-pw="settings-back-button"]').click();
  await page.waitForTimeout(1000);
  // await page.locator('[data-pw="sidebar-v2-toggle"]').first().click();

  await expectVisible(page, '[data-pw="Total sales-main-container"]');
  console.log("  ✅ Classy UI verified");
}

/**
 * Verifies Breezy (V2) UI is active
 * Note: Unlike Classy, Breezy requires manual navigation back to home screen
 */
async function verifyBreezyUI(page: Page): Promise<void> {
  // Close settings first
  console.log("  🔙 Closing settings to verify Breezy UI...");
  const settingsBack = page.locator('[data-pw="settings-back-button"]');
  if (await settingsBack.isVisible()) {
    await settingsBack.click();
    await page.waitForTimeout(500);
    console.log("  ✅ Settings closed");
  } else {
    console.log("  ℹ️ Settings back button not visible");
  }

  // Close sidebar - try sidebar-v2-toggle
  console.log("  🔄 Attempting to close sidebar...");

  // const closeSidebar = page.locator('[data-pw="sidebar-v2-toggle"]').first();
  // if (await closeSidebar.isVisible()) {
  //   await closeSidebar.click();
  //   await page.waitForTimeout(1000);
  //   console.log('  ✅ Sidebar closed via sidebar-v2-toggle first()');
  // }

  // Now verify Breezy UI
  console.log("  🔍 Verifying Breezy UI...");
  await page.waitForTimeout(1000);
  await expectVisible(page, '[data-pw="v2-dandelion-wrapper"]');
  console.log("  ✅ Breezy UI verified");
}

/**
 * Reopens settings using V1 (Classy) navigation flow
 */
async function reopenSettingsV1Flow(page: Page): Promise<void> {
  console.log("  🔄 Reopening settings (V1 flow)...");

  // page.reload() is not available on the iOS proxy — the WebView state
  // persists in the app, so we just navigate back to home and reopen settings.
  if (typeof (page as any).reload === "function") {
    await page.reload();
    await page.waitForLoadState("domcontentloaded");
  }
  await page.waitForTimeout(1000);

  await page.locator('button[data-pw="v2-merchant-initial"]').click();
  await page.waitForTimeout(1000);

  await page.locator('[data-pw="sidebar-v2-footer"]').click();
  await page.waitForTimeout(500);

  // Verify settings heading — getByRole not available on iOS proxy; use evaluate fallback
  const hasSettingsHeading = await (page as any).evaluate(() =>
    Array.from(document.querySelectorAll("h1,h2,h3,h4,h5,h6")).some(
      (e) => (e.textContent || "").trim() === "Settings",
    ),
  );
  if (!hasSettingsHeading) throw new Error("Settings heading not found");
  console.log("  ✅ Settings reopened (V1)");
}
