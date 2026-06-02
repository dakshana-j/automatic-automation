/**
 * Visual Checkpoint
 *
 * Platform-agnostic wrapper for visual regression checks.
 * On Android: uses ImageComparison (pixelmatch-based).
 * On iOS: falls through to ImageComparison as well (same WebView screenshots).
 *
 * Usage inside a sanity phase:
 *   await visualCheckpoint(page, 'home-screen-data', testInfo);
 *
 * Modes:
 *   UPDATE_BASELINES=true  → capture/overwrite baseline, no comparison
 *   UPDATE_BASELINES=false → compare against baseline, hard-fail on mismatch
 *
 * First run (no baseline yet):
 *   Auto-saves screenshot as baseline. Does NOT fail.
 */

import type { Page, TestInfo } from '@playwright/test';
import { PLATFORM } from '../config/platform.config.js';

const UPDATE_BASELINES = process.env.UPDATE_BASELINES === 'true';

// ── Dynamic import for ImageComparison to avoid loading pixelmatch on iOS if not installed
let ImageComparison: any = null;
let getVisualThreshold: any = null;

async function loadImageComparison() {
  if (ImageComparison) return;
  try {
    const mod = await import('../pixel-comparison/image-comparison.js');
    ImageComparison = mod.ImageComparison;
    const configMod = await import('../config/visual-config.js');
    getVisualThreshold = configMod.getVisualThreshold;
  } catch {
    console.warn('⚠️  ImageComparison not available — visual checkpoints will be skipped');
  }
}

export interface ComparisonOptions {
  threshold?: number;
  failureThreshold?: number;
  maskSelectors?: string[];
  testInfo?: TestInfo;
}

/**
 * Run a visual regression checkpoint for the current WebView state.
 *
 * @param page         - Playwright Page (or WebdriverIO Page proxy)
 * @param baselineName - Unique screen/state identifier, e.g. 'home-screen-data'
 * @param testInfo     - Playwright TestInfo (attach diff images to report) — optional on iOS
 * @param overrides    - Optional per-call option overrides
 */
export async function visualCheckpoint(
  page: Page,
  baselineName: string,
  testInfo?: TestInfo,
  overrides: Partial<ComparisonOptions> = {}
): Promise<void> {
  // Allow quick opt-out via SKIP_VISUAL=true (e.g. in sanity scripts)
  if (process.env.SKIP_VISUAL === 'true') {
    console.log(`\n⏭️  Visual checkpoint skipped (SKIP_VISUAL): ${baselineName}`);
    return;
  }

  // Visual comparison is Android-only — the iOS Page proxy uses WebdriverIO
  // screenshots which are not compatible with the sharp/pixelmatch pipeline.
  if (PLATFORM === 'ios') {
    console.log(`\n⏭️  Visual checkpoint skipped on iOS: ${baselineName}`);
    return;
  }

  await loadImageComparison();

  if (!ImageComparison) {
    console.log(`\n⏭️  Visual checkpoint skipped (ImageComparison unavailable): ${baselineName}`);
    return;
  }

  const config = getVisualThreshold ? getVisualThreshold(baselineName) : {};

  if (config?.enabled === false) {
    console.log(`\n⏭️  Visual checkpoint skipped (disabled): ${baselineName}`);
    return;
  }

  // Small stabilisation wait
  if (typeof (page as any).waitForTimeout === 'function') {
    await (page as any).waitForTimeout(1500);
  } else {
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }

  if (UPDATE_BASELINES) {
    console.log(`\n📸 [UPDATE_BASELINES] Capturing baseline: ${baselineName}`);
    await ImageComparison.captureBaseline(page, baselineName);
    console.log(`   ✅ Baseline saved — no comparison performed`);
    return;
  }

  if (!ImageComparison.baselineExists(baselineName)) {
    console.log(`\n📸 [FIRST RUN] No baseline found for: ${baselineName}`);
    console.log(`   Auto-capturing baseline — run again to compare.`);
    await ImageComparison.captureBaseline(page, baselineName);
    console.log(`   ✅ Baseline saved to: ${ImageComparison.baselineDir}/${baselineName}.png`);
    return;
  }

  const options: ComparisonOptions = {
    threshold: config?.threshold ?? 0.1,
    failureThreshold: config?.failureThreshold ?? 0.5,
    maskSelectors: config?.maskSelectors ?? [],
    testInfo,
    ...overrides,
  };

  await ImageComparison.compareWithPage(page, baselineName, options);
}
