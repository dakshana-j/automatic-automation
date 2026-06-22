/**
 * Theme Helper Functions
 * Utilities for managing and ensuring theme state
 */

import { Page, expect } from "@playwright/test";
import { expectVisible } from "./ios-safe-expect.js";
import { clickElement } from "../../utils/element-helpers.js";

async function evalVisible(page: Page, selector: string): Promise<boolean> {
  return (page as any).evaluate((sel: string) => {
    const el = document.querySelector(sel) as HTMLElement | null;
    if (!el) return false;
    const s = window.getComputedStyle(el);
    if (s.display === "none" || s.visibility === "hidden" || s.opacity === "0")
      return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }, selector);
}

/**
 * Ensures Classy theme is active before running validations
 * Checks current theme and switches to Classy if needed
 */
export async function ensureClassyTheme(page: Page): Promise<void> {
  console.log("\n🎨 Ensuring Classy theme is active...");

  if (await evalVisible(page, '[data-pw="Total sales-main-container"]')) {
    console.log("✅ Classy theme already active");
    return;
  }

  console.log("🔄 Classy theme not detected, switching now...");

  await page.locator('[data-pw="v2-merchant-initial"]').click();
  await page.waitForTimeout(500);
  await page.locator('[data-pw="sidebar-v2-footer"]').nth(0).click();
  await page.waitForTimeout(500);

  // Open vibe modal
  const vibeLabelVisible = await evalVisible(page, '[data-pw="vibe-label"]');
  if (vibeLabelVisible) {
    await page.locator('[data-pw="vibe-label"]').click();
    await page.waitForTimeout(500);
  } else {
    await (page as any).evaluate(() => {
      const btn = Array.from(document.querySelectorAll("button")).find((b) =>
        /^Vibe /i.test(b.innerText || b.textContent || ""),
      );
      (btn as HTMLButtonElement | undefined)?.click();
    });
    await page.waitForTimeout(500);
  }

  await expectVisible(page, '[data-pw="vibes-list"]');
  console.log("  🎨 Vibe modal opened");

  await expectVisible(page, '[data-pw="vibe-option-classy"]');

  // Click radio directly via JS to bypass CSS hidden input issue
  await (page as any).evaluate(() => {
    const radio = document.querySelector(
      '[data-pw="vibe-option-classy"] input[type="radio"]',
    ) as HTMLElement | null;
    radio?.click();
  });
  await page.waitForTimeout(300);

  await clickElement(page, '[data-pw="select-vibe-button"]');
  await page.waitForTimeout(2000);

  console.log("  ✅ Classy theme selected");

  await expectVisible(page, '[data-pw="Total sales-main-container"]');
  console.log("✅ Successfully switched to Classy theme");
}

/**
 * Checks if Classy theme is currently active
 */
export async function isClassyThemeActive(page: Page): Promise<boolean> {
  return evalVisible(page, '[data-pw="Total sales-main-container"]');
}

/**
 * Checks if Breezy theme is currently active
 */
export async function isBreezyThemeActive(page: Page): Promise<boolean> {
  return evalVisible(page, '[data-pw="v2-dandelion-wrapper"]');
}
