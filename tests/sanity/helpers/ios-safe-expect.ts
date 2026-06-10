/**
 * ios-safe-expect.ts
 *
 * Platform-safe assertion helpers.
 *
 * On Android the `page` is a real Playwright Page and `page.locator()` returns
 * a real Locator — so Playwright's `expect(locator).toBeVisible()` etc. work
 * normally.
 *
 * On iOS the `page` is the WebdriverIO proxy from ios-device-manager.ts and
 * `page.locator()` returns a plain object, NOT a Playwright Locator.  Playwright
 * `expect()` matchers fail with "toBeVisible can be only used with Locator object".
 *
 * These helpers call `page.evaluate()` (which runs JS inside the WebView) for
 * iOS and fall back to the standard Playwright matchers for Android.
 *
 * Usage:
 *   import { expectVisible, expectText, expectContains, expectNotVisible } from './ios-safe-expect.js';
 *   await expectVisible(page, '[data-pw="foo"]');
 *   await expectText(page, '[data-pw="foo"]', 'Hello');
 */

import { Page, expect } from '@playwright/test';
import { isIOS } from '../../config/platform.config.js';

// ── Internal helpers ────────────────────────────────────────────────────────

async function evalVisible(page: Page, selector: string, nth = 0): Promise<boolean> {
  return (page as any).evaluate(
    ({ sel, n }: { sel: string; n: number }) => {
      const el = document.querySelectorAll(sel)[n] as HTMLElement | undefined;
      if (!el) return false;
      const s = window.getComputedStyle(el);
      if (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0') return false;
      // Use getBoundingClientRect as the source of truth — handles both position:fixed
      // elements and elements nested inside fixed ancestors (where offsetParent is null)
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    },
    { sel: selector, n: nth },
  ) as Promise<boolean>;
}

async function evalText(page: Page, selector: string, nth = 0): Promise<string> {
  return (page as any).evaluate(
    ({ sel, n }: { sel: string; n: number }) => {
      const el = document.querySelectorAll(sel)[n] as HTMLElement | undefined;
      return el ? (el.textContent || (el as HTMLElement).innerText || '') : '';
    },
    { sel: selector, n: nth },
  ) as Promise<string>;
}

async function evalExists(page: Page, selector: string): Promise<boolean> {
  return (page as any).evaluate(
    (sel: string) => document.querySelectorAll(sel).length > 0,
    selector,
  ) as Promise<boolean>;
}

async function evalChecked(page: Page, selector: string, nth = 0): Promise<boolean> {
  return (page as any).evaluate(
    ({ sel, n }: { sel: string; n: number }) => {
      const el = document.querySelectorAll(sel)[n] as HTMLInputElement | undefined;
      return el ? el.checked : false;
    },
    { sel: selector, n: nth },
  ) as Promise<boolean>;
}

async function evalEnabled(page: Page, selector: string, nth = 0): Promise<boolean> {
  return (page as any).evaluate(
    ({ sel, n }: { sel: string; n: number }) => {
      const el = document.querySelectorAll(sel)[n] as HTMLButtonElement | HTMLInputElement | undefined;
      return el ? !el.disabled : false;
    },
    { sel: selector, n: nth },
  ) as Promise<boolean>;
}

async function pollUntil(
  condition: () => Promise<boolean>,
  errorMsg: string,
  timeout = 15000,
): Promise<void> {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    try { if (await condition()) return; } catch { /* retry */ }
    await new Promise(r => setTimeout(r, 500));
  }
  throw new Error(errorMsg);
}

// ── Public API ───────────────────────────────────────────────────────────────

/** Assert element is visible. nth=0 means first match. */
export async function expectVisible(page: Page, selector: string, nth = 0, timeout = 15000): Promise<void> {
  if (isIOS) {
    await pollUntil(
      () => evalVisible(page, selector, nth),
      `expectVisible: "${selector}"[${nth}] not visible after ${timeout}ms`,
      timeout,
    );
  } else {
    const loc = page.locator(selector);
    await expect(nth === 0 ? loc.first() : loc.nth(nth)).toBeVisible({ timeout });
  }
}

/** Assert element is NOT visible (or absent). */
export async function expectNotVisible(page: Page, selector: string, nth = 0, timeout = 15000): Promise<void> {
  if (isIOS) {
    await pollUntil(
      async () => !(await evalVisible(page, selector, nth)),
      `expectNotVisible: "${selector}"[${nth}] still visible after ${timeout}ms`,
      timeout,
    );
  } else {
    const loc = page.locator(selector);
    await expect(nth === 0 ? loc.first() : loc.nth(nth)).not.toBeVisible({ timeout });
  }
}

/** Assert element's text exactly equals expected (trimmed). */
export async function expectText(page: Page, selector: string, expected: string, nth = 0, timeout = 15000): Promise<void> {
  if (isIOS) {
    let actual = '';
    await pollUntil(
      async () => {
        actual = (await evalText(page, selector, nth)).trim();
        return actual === expected.trim();
      },
      `expectText: "${selector}"[${nth}] expected "${expected}", got "${actual}" after ${timeout}ms`,
      timeout,
    );
  } else {
    const loc = page.locator(selector);
    await expect(nth === 0 ? loc.first() : loc.nth(nth)).toHaveText(expected, { timeout });
  }
}

/** Assert element's text contains expected substring. */
export async function expectContains(page: Page, selector: string, expected: string, nth = 0, timeout = 15000): Promise<void> {
  if (isIOS) {
    let actual = '';
    await pollUntil(
      async () => {
        actual = await evalText(page, selector, nth);
        return actual.includes(expected);
      },
      `expectContains: "${selector}"[${nth}] expected to contain "${expected}", got "${actual}" after ${timeout}ms`,
      timeout,
    );
  } else {
    const loc = page.locator(selector);
    await expect(nth === 0 ? loc.first() : loc.nth(nth)).toContainText(expected, { timeout });
  }
}

/** Assert element is enabled (not disabled). */
export async function expectEnabled(page: Page, selector: string, nth = 0, timeout = 15000): Promise<void> {
  if (isIOS) {
    await pollUntil(
      () => evalEnabled(page, selector, nth),
      `expectEnabled: "${selector}"[${nth}] not enabled after ${timeout}ms`,
      timeout,
    );
  } else {
    const loc = page.locator(selector);
    await expect(nth === 0 ? loc.first() : loc.nth(nth)).toBeEnabled({ timeout });
  }
}

/** Assert element is disabled. */
export async function expectDisabled(page: Page, selector: string, nth = 0, timeout = 15000): Promise<void> {
  if (isIOS) {
    await pollUntil(
      async () => !(await evalEnabled(page, selector, nth)),
      `expectDisabled: "${selector}"[${nth}] not disabled after ${timeout}ms`,
      timeout,
    );
  } else {
    const loc = page.locator(selector);
    await expect(nth === 0 ? loc.first() : loc.nth(nth)).toBeDisabled({ timeout });
  }
}

/** Assert checkbox/radio is checked. */
export async function expectChecked(page: Page, selector: string, nth = 0, timeout = 15000): Promise<void> {
  if (isIOS) {
    await pollUntil(
      () => evalChecked(page, selector, nth),
      `expectChecked: "${selector}"[${nth}] not checked after ${timeout}ms`,
      timeout,
    );
  } else {
    const loc = page.locator(selector);
    await expect(nth === 0 ? loc.first() : loc.nth(nth)).toBeChecked({ timeout });
  }
}

/** Assert element is NOT checked. */
export async function expectNotChecked(page: Page, selector: string, nth = 0, timeout = 15000): Promise<void> {
  if (isIOS) {
    await pollUntil(
      async () => !(await evalChecked(page, selector, nth)),
      `expectNotChecked: "${selector}"[${nth}] still checked after ${timeout}ms`,
      timeout,
    );
  } else {
    const loc = page.locator(selector);
    await expect(nth === 0 ? loc.first() : loc.nth(nth)).not.toBeChecked({ timeout });
  }
}

/** Assert text exists anywhere in the DOM (for getByText-style checks). */
export async function expectTextInDOM(page: Page, text: string, timeout = 15000): Promise<void> {
  if (isIOS) {
    let found = false;
    await pollUntil(
      async () => {
        found = await (page as any).evaluate((txt: string) =>
          Array.from(document.querySelectorAll('*')).some(
            e => (e.textContent || '').includes(txt)
          ), text) as boolean;
        return found;
      },
      `expectTextInDOM: "${text}" not found in DOM after ${timeout}ms`,
      timeout,
    );
  } else {
    await expect(page.getByText(text, { exact: false }).first()).toBeVisible({ timeout });
  }
}
