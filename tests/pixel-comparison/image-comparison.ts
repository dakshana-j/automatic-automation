/**
 * Image Comparison Utility
 *
 * Provides pixel-level image comparison for visual regression testing.
 * Built for Playwright Android — uses Page.screenshot() for WebView captures.
 *
 * Key features:
 * - Device-independent comparison: both baseline and actual are normalized
 *   to a fixed canonical resolution (CANONICAL_WIDTH × CANONICAL_HEIGHT)
 *   using sharp before pixelmatch runs. This means baselines captured on a
 *   Pixel 7 will correctly compare against runs on a Samsung S21, OnePlus,
 *   or any other device — physical resolution differences are irrelevant.
 * - DOM-based masking: resolves CSS selectors to bounding boxes at runtime,
 *   scales them to the canonical resolution, and paints those regions grey
 *   on both images before pixelmatch runs. Dynamic content (₹ values, %
 *   changes, dates) is excluded; structural layout, colors, fonts and
 *   spacing are strictly validated.
 * - Hard fail: throws on mismatch — caller does not need to check return value.
 * - Diff images are saved and attached to Playwright test results on failure.
 */

import * as fs from 'fs';
import * as path from 'path';
import { Page, TestInfo } from '@playwright/test';
import type { PNG as PNGType } from 'pngjs';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import sharp from 'sharp';

// ─── Canonical resolution ─────────────────────────────────────────────────────
// All screenshots (baseline and actual) are resized to this fixed size before
// comparison. 390×844 matches the logical CSS viewport used by most Android
// WebViews regardless of physical device resolution (matches iPhone 14 logical
// pixels too, making it a universal safe target).
// Change these if your WebView uses a different viewport.
const CANONICAL_WIDTH  = 390;
const CANONICAL_HEIGHT = 844;

// ─── Types ────────────────────────────────────────────────────────────────────

export interface MaskRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ComparisonOptions {
  /** pixelmatch sensitivity (0–1). Lower = stricter. Default: 0.1 */
  threshold?: number;
  /** Include anti-aliasing detection. Default: true */
  includeAA?: boolean;
  /** Opacity of unchanged pixels in diff image. Default: 0.1 */
  alpha?: number;
  /** RGB colour for mismatched pixels in diff. Default: red [255,0,0] */
  diffColor?: [number, number, number];
  /** Max allowed mismatch percentage (0–100). Throws if exceeded. Default: 0.5 */
  failureThreshold?: number;
  /**
   * CSS selectors whose bounding boxes will be masked (painted grey) on both
   * baseline and actual before pixelmatch runs.
   * Bounding boxes are resolved from the live DOM (in CSS pixels) and then
   * scaled to the canonical resolution automatically.
   */
  maskSelectors?: string[];
  /** Playwright TestInfo — when provided, diff image is attached to test report */
  testInfo?: TestInfo;
}

export interface ComparisonResult {
  matched: boolean;
  mismatchPercentage: number;
  totalPixels: number;
  mismatchedPixels: number;
  diffImagePath?: string;
  baselinePath: string;
  actualPath: string;
  dimensions: { width: number; height: number };
}

// ─── Constants ────────────────────────────────────────────────────────────────

const MASK_GREY = 128;

// ─── ImageComparison class ────────────────────────────────────────────────────

export class ImageComparison {
  static readonly baselineDir = 'tests/pixel-comparison/baselines';
  static readonly actualDir   = 'test-results/screenshots/actual';
  static readonly diffDir     = 'test-results/screenshots/diff';

  private static readonly defaultOptions: Required<Omit<ComparisonOptions, 'maskSelectors' | 'testInfo'>> = {
    threshold:        0.1,
    includeAA:        true,
    alpha:            0.1,
    diffColor:        [255, 0, 0],
    failureThreshold: 0.5,
  };

  // ─── Directory helpers ─────────────────────────────────────────────────────

  static ensureDirectories(): void {
    [this.baselineDir, this.actualDir, this.diffDir].forEach(dir => {
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    });
  }

  static sanitizeFilename(name: string): string {
    return name
      .replace(/[^a-z0-9]/gi, '-')
      .replace(/-+/g, '-')
      .toLowerCase()
      .substring(0, 100);
  }

  // ─── Normalization ─────────────────────────────────────────────────────────

  /**
   * Resize a PNG file to the canonical resolution using sharp (Lanczos).
   * Returns the resized image as a pngjs PNG object ready for pixelmatch.
   *
   * Both baseline and actual go through this — so regardless of which device
   * captured each, they are always compared at the same canonical size.
   */
  private static async normalizeImage(imagePath: string): Promise<PNGType> {
    const resizedBuffer = await sharp(imagePath)
      .resize(CANONICAL_WIDTH, CANONICAL_HEIGHT, {
        fit:    'fill',   // stretch to exact size — WebView viewport is fixed
        kernel: sharp.kernel.lanczos3,
      })
      .png()
      .toBuffer();

    return PNG.sync.read(resizedBuffer);
  }

  /**
   * Resize a raw PNG buffer (e.g. captured baseline in memory) to canonical.
   */
  private static async normalizeBuffer(buffer: Buffer): Promise<PNGType> {
    const resizedBuffer = await sharp(buffer)
      .resize(CANONICAL_WIDTH, CANONICAL_HEIGHT, {
        fit:    'fill',
        kernel: sharp.kernel.lanczos3,
      })
      .png()
      .toBuffer();

    return PNG.sync.read(resizedBuffer);
  }

  /**
   * Scale a bounding box from actual device CSS pixels to canonical pixels.
   * Used so mask regions are correct after normalization.
   *
   * @param box         - Bounding box in CSS pixels (from Playwright boundingBox())
   * @param actualW     - Actual screenshot width in pixels (before resize)
   * @param actualH     - Actual screenshot height in pixels (before resize)
   */
  private static scaleRegion(
    box: MaskRegion,
    actualW: number,
    actualH: number
  ): MaskRegion {
    const scaleX = CANONICAL_WIDTH  / actualW;
    const scaleY = CANONICAL_HEIGHT / actualH;
    return {
      x:      Math.floor(box.x      * scaleX),
      y:      Math.floor(box.y      * scaleY),
      width:  Math.ceil(box.width   * scaleX),
      height: Math.ceil(box.height  * scaleY),
    };
  }

  // ─── PNG helpers ───────────────────────────────────────────────────────────

  private static saveImage(image: PNGType, imagePath: string): void {
    fs.writeFileSync(imagePath, PNG.sync.write(image));
  }

  /**
   * Paint a rectangular region grey (R=G=B=128, A=255) on a PNG image.
   * Modifies the image data buffer in-place.
   */
  private static paintRegionGrey(image: PNGType, region: MaskRegion): void {
    const imgW = image.width;
    const imgH = image.height;
    const rX = Math.max(0, region.x);
    const rY = Math.max(0, region.y);
    const rW = Math.min(region.width,  imgW - rX);
    const rH = Math.min(region.height, imgH - rY);

    for (let row = rY; row < rY + rH; row++) {
      for (let col = rX; col < rX + rW; col++) {
        const idx = (row * image.width + col) * 4;
        image.data[idx]     = MASK_GREY;
        image.data[idx + 1] = MASK_GREY;
        image.data[idx + 2] = MASK_GREY;
        image.data[idx + 3] = 255;
      }
    }
  }

  // ─── Mask resolution ──────────────────────────────────────────────────────

  /**
   * Resolve CSS selectors → bounding boxes from the live DOM using Playwright.
   * Returns boxes in CSS pixel space (before any scaling).
   * Silently skips selectors that don't match any element.
   */
  static async resolveMaskRegions(
    page: Page,
    selectors: string[]
  ): Promise<MaskRegion[]> {
    const regions: MaskRegion[] = [];

    for (const selector of selectors) {
      try {
        const box = await page.locator(selector).first().boundingBox({ timeout: 3000 });
        if (box) {
          regions.push({
            x:      Math.floor(box.x),
            y:      Math.floor(box.y),
            width:  Math.ceil(box.width),
            height: Math.ceil(box.height),
          });
        } else {
          console.log(`   ⚠️  Mask selector not found (skipped): ${selector}`);
        }
      } catch {
        console.log(`   ⚠️  Mask selector timed out (skipped): ${selector}`);
      }
    }

    return regions;
  }

  // ─── Core comparison ───────────────────────────────────────────────────────

  /**
   * Compare the current WebView state against a saved baseline PNG.
   *
   * Steps:
   * 1. Take WebView screenshot via page.screenshot()
   * 2. Resolve maskSelectors → bounding boxes (in CSS pixels)
   * 3. Normalize both actual and baseline to CANONICAL_WIDTH×CANONICAL_HEIGHT
   * 4. Scale mask regions to canonical pixel space
   * 5. Paint mask regions grey on both normalized images
   * 6. Run pixelmatch on the normalized, masked images
   * 7. Throw if mismatch % > failureThreshold, attach diff to Playwright report
   *
   * @param page         - Playwright Page (WebView context)
   * @param baselineName - Unique screen identifier e.g. 'home-screen-data'
   * @param options      - Comparison options including maskSelectors
   */
  static async compareWithPage(
    page: Page,
    baselineName: string,
    options: ComparisonOptions = {}
  ): Promise<ComparisonResult> {
    this.ensureDirectories();

    const opts = {
      ...this.defaultOptions,
      ...options,
      maskSelectors: options.maskSelectors ?? [],
      testInfo:      options.testInfo,
    };

    const sanitizedName = this.sanitizeFilename(baselineName);
    const baselinePath  = path.join(this.baselineDir, `${sanitizedName}.png`);
    const actualPath    = path.join(this.actualDir,   `${sanitizedName}_actual.png`);
    const diffPath      = path.join(this.diffDir,     `${sanitizedName}_diff.png`);

    if (!fs.existsSync(baselinePath)) {
      throw new Error(
        `Baseline not found: ${baselinePath}\n` +
        `Run with UPDATE_BASELINES=true to capture a baseline first.`
      );
    }

    console.log(`\n🔍 Visual checkpoint: ${baselineName}`);

    // ── 1. Capture actual screenshot (raw, device resolution) ─────────────
    await page.screenshot({ path: actualPath, fullPage: false });
    console.log(`   📸 Screenshot captured (raw device resolution)`);

    // ── 2. Resolve mask regions in CSS pixel space ─────────────────────────
    let rawMaskRegions: MaskRegion[] = [];
    if (opts.maskSelectors.length > 0) {
      console.log(`   🎭 Resolving ${opts.maskSelectors.length} mask selector(s)...`);
      rawMaskRegions = await this.resolveMaskRegions(page, opts.maskSelectors);
      console.log(`   ✅ Resolved ${rawMaskRegions.length} mask region(s)`);
    }

    // ── 3. Get raw actual dimensions (needed for scale factor calculation) ─
    const rawActualMeta  = await sharp(actualPath).metadata();
    const rawActualW     = rawActualMeta.width  ?? CANONICAL_WIDTH;
    const rawActualH     = rawActualMeta.height ?? CANONICAL_HEIGHT;

    // ── 4. Normalize both images to canonical resolution ───────────────────
    console.log(
      `   📐 Normalizing: actual ${rawActualW}×${rawActualH}px → ` +
      `${CANONICAL_WIDTH}×${CANONICAL_HEIGHT}px (canonical)`
    );
    const normalizedActual    = await this.normalizeImage(actualPath);
    const normalizedBaseline  = await this.normalizeImage(baselinePath);

    // ── 5. Scale mask regions to canonical pixel space and paint ──────────
    if (rawMaskRegions.length > 0) {
      for (const region of rawMaskRegions) {
        const scaled = this.scaleRegion(region, rawActualW, rawActualH);
        this.paintRegionGrey(normalizedBaseline, scaled);
        this.paintRegionGrey(normalizedActual,   scaled);
      }
      console.log(`   🎭 Applied ${rawMaskRegions.length} mask(s) at canonical scale`);
    }

    // ── 6. pixelmatch on normalized images ────────────────────────────────
    const { width, height } = normalizedActual;
    const diffImg = new PNG({ width, height });

    const mismatchedPixels = pixelmatch(
      normalizedBaseline.data,
      normalizedActual.data,
      diffImg.data,
      width,
      height,
      {
        threshold: opts.threshold,
        includeAA: opts.includeAA,
        alpha:     opts.alpha,
        diffColor: opts.diffColor,
      }
    );

    const totalPixels        = width * height;
    const mismatchPercentage = parseFloat(((mismatchedPixels / totalPixels) * 100).toFixed(4));
    const matched            = mismatchPercentage <= opts.failureThreshold;

    // Save diff image always (useful for debugging)
    this.saveImage(diffImg, diffPath);

    const result: ComparisonResult = {
      matched,
      mismatchPercentage,
      totalPixels,
      mismatchedPixels,
      diffImagePath: diffPath,
      baselinePath,
      actualPath,
      dimensions: { width, height },
    };

    if (matched) {
      console.log(
        `   ✅ Visual match: ${mismatchPercentage}% difference ` +
        `(threshold: ${opts.failureThreshold}%)`
      );
      return result;
    }

    // ── 7. Hard fail — attach diff + actual to Playwright report ──────────
    if (opts.testInfo) {
      try {
        await opts.testInfo.attach(`visual-diff-${sanitizedName}`, {
          path: diffPath, contentType: 'image/png',
        });
        await opts.testInfo.attach(`visual-actual-${sanitizedName}`, {
          path: actualPath, contentType: 'image/png',
        });
        console.log(`   📎 Diff and actual images attached to test report`);
      } catch {
        // Non-fatal — don't mask the real error
      }
    }

    throw new Error(
      `\n❌ Visual regression FAILED: ${baselineName}\n` +
      `   Mismatch:  ${mismatchPercentage}% (threshold: ${opts.failureThreshold}%)\n` +
      `   Pixels:    ${mismatchedPixels} of ${totalPixels} differ\n` +
      `   Device:    ${rawActualW}×${rawActualH}px → normalized to ${CANONICAL_WIDTH}×${CANONICAL_HEIGHT}px\n` +
      `   Diff:      ${diffPath}\n` +
      `   Actual:    ${actualPath}\n` +
      `   Baseline:  ${baselinePath}\n` +
      `   → To update baseline: run with UPDATE_BASELINES=true`
    );
  }

  // ─── Baseline management ───────────────────────────────────────────────────

  /**
   * Capture a new baseline from the current WebView state.
   * The raw screenshot is saved directly — normalization happens at compare
   * time so both baseline and actual are always normalized together.
   */
  static async captureBaseline(page: Page, baselineName: string): Promise<string> {
    this.ensureDirectories();
    const sanitizedName = this.sanitizeFilename(baselineName);
    const baselinePath  = path.join(this.baselineDir, `${sanitizedName}.png`);
    await page.screenshot({ path: baselinePath, fullPage: false });
    console.log(`   💾 Baseline captured: ${baselinePath}`);
    return baselinePath;
  }

  static baselineExists(baselineName: string): boolean {
    const sanitizedName = this.sanitizeFilename(baselineName);
    return fs.existsSync(path.join(this.baselineDir, `${sanitizedName}.png`));
  }

  static listBaselines(): string[] {
    if (!fs.existsSync(this.baselineDir)) return [];
    return fs.readdirSync(this.baselineDir)
      .filter(f => f.endsWith('.png'))
      .map(f => path.basename(f, '.png'));
  }

  static deleteBaseline(baselineName: string): boolean {
    const p = path.join(this.baselineDir, `${this.sanitizeFilename(baselineName)}.png`);
    if (fs.existsSync(p)) { fs.unlinkSync(p); return true; }
    return false;
  }

  static cleanup(keepBaselines = true): void {
    const dirs = keepBaselines
      ? [this.actualDir, this.diffDir]
      : [this.baselineDir, this.actualDir, this.diffDir];
    let count = 0;
    dirs.forEach(dir => {
      if (fs.existsSync(dir)) {
        count += fs.readdirSync(dir).length;
        fs.rmSync(dir, { recursive: true, force: true });
      }
    });
    if (count > 0) console.log(`🧹 Cleaned ${count} image comparison artifact(s)`);
  }

  // ─── Legacy file-to-file comparison ───────────────────────────────────────

  static compareImages(
    imagePath1: string,
    imagePath2: string,
    options: Omit<ComparisonOptions, 'maskSelectors' | 'testInfo'> = {}
  ): ComparisonResult {
    this.ensureDirectories();
    const opts = { ...this.defaultOptions, ...options };

    const img1 = PNG.sync.read(fs.readFileSync(imagePath1));
    const img2 = PNG.sync.read(fs.readFileSync(imagePath2));

    if (img1.width !== img2.width || img1.height !== img2.height) {
      throw new Error(
        `Image dimensions don't match!\n` +
        `Image 1: ${img1.width}×${img1.height}\n` +
        `Image 2: ${img2.width}×${img2.height}`
      );
    }

    const { width, height } = img1;
    const diffImg = new PNG({ width, height });

    const mismatchedPixels = pixelmatch(
      img1.data, img2.data, diffImg.data, width, height,
      { threshold: opts.threshold, includeAA: opts.includeAA, alpha: opts.alpha, diffColor: opts.diffColor }
    );

    const totalPixels        = width * height;
    const mismatchPercentage = parseFloat(((mismatchedPixels / totalPixels) * 100).toFixed(4));
    const matched            = mismatchPercentage <= opts.failureThreshold;

    let diffImagePath: string | undefined;
    if (!matched) {
      const diffPath = path.join(
        this.diffDir,
        `${this.sanitizeFilename(path.basename(imagePath1))}_diff.png`
      );
      this.saveImage(diffImg, diffPath);
      diffImagePath = diffPath;
    }

    return { matched, mismatchPercentage, totalPixels, mismatchedPixels,
             diffImagePath, baselinePath: imagePath1, actualPath: imagePath2,
             dimensions: { width, height } };
  }
}
