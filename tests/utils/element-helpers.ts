/**
 * Element Helpers
 *
 * Minimal platform-agnostic utilities.
 * Works with both Playwright Page (Android) and the WebdriverIO Page proxy (iOS).
 */

import type { Page } from '@playwright/test';

// Accept both Playwright Page and WebdriverIO Browser (iOS) — internally treated as any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyDriver = Page | any;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare const document: any;
declare type HTMLElement = any;

/** WDA connection error substrings — used to detect Appium/WDA crashes */
const WDA_CONNECTION_ERRORS = [
  'ECONNREFUSED',
  'Could not proxy',
  'socket hang up',
  'ECONNRESET',
];

function isWdaConnectionError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return WDA_CONNECTION_ERRORS.some((s) => msg.includes(s));
}

/**
 * Simple wait/pause
 */
export async function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Log step with formatting
 */
export function logStep(step: string, emoji: string = '▶'): void {
  console.log(`\n${emoji} ${step}`);
}

/**
 * Click element using JS click (more reliable in WebView).
 * Works on both Playwright and WebdriverIO Page proxies.
 * @param index - which element to click if multiple match (default: 0)
 */
export async function clickElement(
  page: AnyDriver,
  selector: string,
  index: number = 0
): Promise<void> {
  // Try Playwright locator API first (Android)
  try {
    const locator = (page as any).locator(selector);
    if (typeof locator?.nth === 'function') {
      const target = index === 0 ? locator.first() : locator.nth(index);
      await target.waitFor({ state: 'visible', timeout: 10000 });
      await target.click();
      return;
    }
  } catch (err) {
    if (isWdaConnectionError(err)) {
      throw new Error(
        `WDA connection lost while clicking "${selector}": ${(err as Error).message}`
      );
    }
    // Fall through to WebdriverIO path
  }

  // WebdriverIO path (iOS)
  try {
    const driver = page as any;
    const elements = await driver.$$(selector);

    if (elements.length === 0) {
      throw new Error(`No elements found for: ${selector}`);
    }
    if (index >= elements.length) {
      throw new Error(`Index ${index} out of bounds. Found ${elements.length} elements for: ${selector}`);
    }

    const targetElement = elements[index];
    await targetElement.waitForDisplayed({ timeout: 10000 });
    await targetElement.waitForClickable({ timeout: 10000 });

    await driver.execute(
      (sel: string, idx: number) => {
        const els = document.querySelectorAll(sel);
        if (els[idx]) (els[idx] as HTMLElement).click();
      },
      selector,
      index
    );
  } catch (err) {
    if (isWdaConnectionError(err)) {
      throw new Error(
        `WDA connection lost while clicking "${selector}": ${(err as Error).message}`
      );
    }
    throw err;
  }
}

/**
 * Fill input field
 */
export async function fillInput(page: AnyDriver, selector: string, value: string): Promise<void> {
  // Playwright path
  try {
    const locator = (page as any).locator(selector);
    if (typeof locator?.fill === 'function') {
      await locator.waitFor({ state: 'visible', timeout: 10000 });
      await locator.fill(value);
      return;
    }
  } catch {
    // Fall through
  }

  // WebdriverIO path
  const driver = page as any;
  const element = await driver.$(selector);
  await element.waitForExist();
  await element.clearValue();
  await element.setValue(value);
}

/**
 * Check if element is visible (returns boolean, doesn't throw)
 */
export async function isVisible(page: AnyDriver, selector: string): Promise<boolean> {
  // Playwright path
  try {
    const locator = (page as any).locator(selector);
    if (typeof locator?.isVisible === 'function') {
      return await locator.isVisible({ timeout: 3000 }).catch(() => false);
    }
  } catch {
    // Fall through
  }

  // WebdriverIO path
  try {
    const driver = page as any;
    const element = await driver.$(selector);
    const exists = await element.isExisting();
    if (!exists) return false;
    return await element.isDisplayed();
  } catch (err) {
    if (isWdaConnectionError(err)) {
      throw new Error(
        `WDA connection lost while checking visibility of "${selector}": ${(err as Error).message}`
      );
    }
    return false;
  }
}

/**
 * Verify element is visible — throws if not found within timeout.
 * Drop-in replacement for the Android verifyElement used in playwright-helpers.
 */
export async function verifyElement(
  page: AnyDriver,
  selector: string,
  description: string,
  timeout = 10000
): Promise<void> {
  try {
    const locator = (page as any).locator(selector);
    if (typeof locator?.waitFor === 'function') {
      await locator.waitFor({ state: 'visible', timeout });
      return;
    }
  } catch {
    // Fall through to WebdriverIO path
  }

  // WebdriverIO path
  const driver = page as any;
  const element = await driver.$(selector);
  await element.waitForDisplayed({ timeout });
  const visible = await element.isDisplayed();
  if (!visible) {
    throw new Error(`Element not visible: ${description} (${selector})`);
  }
}

/**
 * Scroll an element into view without using `el.scrollIntoView()`.
 *
 * On iOS WKWebView, `scrollIntoView()` displaces the fixed top navbar,
 * making subsequent taps miss their targets. This helper instead finds the
 * nearest scrollable ancestor and adjusts its `scrollTop` directly so the
 * element is centred in the viewport without affecting fixed-position UI.
 *
 * On Playwright (Android) it falls back to the standard locator scroll.
 */
export async function scrollIntoSafeView(
  page: AnyDriver,
  selector: string
): Promise<void> {
  // Playwright path (Android) — standard scroll is safe
  try {
    const locator = (page as any).locator(selector);
    if (typeof locator?.scrollIntoViewIfNeeded === 'function') {
      await locator.scrollIntoViewIfNeeded();
      return;
    }
  } catch {
    // Fall through to WebdriverIO path
  }

  // WebdriverIO / iOS path — scroll nearest scrollable ancestor manually
  const driver = page as any;
  await driver.execute((sel: string) => {
    const el = document.querySelector(sel);
    if (!el) return;

    // Walk up the DOM to find the nearest scrollable ancestor
    let parent = el.parentElement;
    while (parent && parent !== document.body) {
      const style = window.getComputedStyle(parent);
      const overflowY = style.overflowY;
      if (overflowY === 'auto' || overflowY === 'scroll') break;
      parent = parent.parentElement;
    }
    const scrollable: HTMLElement = (parent && parent !== document.body)
      ? parent as HTMLElement
      : document.documentElement;

    const elRect = el.getBoundingClientRect();
    const containerRect = scrollable.getBoundingClientRect
      ? scrollable.getBoundingClientRect()
      : { top: 0, height: window.innerHeight };

    const elCenter = elRect.top + elRect.height / 2;
    const containerCenter = containerRect.top + containerRect.height / 2;
    scrollable.scrollTop += elCenter - containerCenter;
  }, selector);
}

