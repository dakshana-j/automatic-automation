/**
 * Meta Ads Creative Journey Helpers — iOS WebDriverIO port of
 * lighthouse/tests/routes/ai/metaAdsCreativeJourney.ts (BZ-2419).
 *
 * Five scenarios all converging on the `create_ad` HITL confirmation card:
 *   1. AI-generated image  -> Meta image ad
 *   2. Provided image URL  -> Meta image ad
 *   3. Provided image URLs -> Meta carousel ad (4 cards)
 *   4. Uploaded image file -> Meta image ad
 *   5. AI-generated video  -> Meta video ad
 *
 * Each scenario lets the HITL auto-approve (10-second countdown) so a real
 * ad is created on the test merchant's Meta account.
 */

import { readFileSync } from 'fs';
import * as path from 'path';
import { Browser } from 'webdriverio';
import { wait, isVisible, clickElement } from '../../utils/element-helpers';
import { enterChatMode, sendChatPrompt, exitChatMode } from './chat-validation-helpers';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare const document: any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare const window: any;
declare type HTMLInputElement = any;

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const DESTINATION_URL = 'https://breeze-shinchan-store.myshopify.com';

const SAMPLE_IMAGE_PATH = path.resolve(process.cwd(), 'tests/data/sample-ad-image.png');

const HITL_TIMEOUT_FAST_MS = 180_000;
const HITL_TIMEOUT_GEN_MS = 360_000;
const HITL_TIMEOUT_VIDEO_GEN_MS = 420_000;

const FUNCTION_CARD_SELECTOR = '[data-pw="function-confirmation-card"]';
const IMAGE_FILE_INPUT_SELECTOR = 'input[type="file"][data-pw="image-file-input"]';
const IMAGE_PREVIEW_SELECTOR = '[data-pw="compact-images-preview"]';
const CANCEL_BTN_SELECTOR = '[data-pw="edit-in-chat-btn"]';
const COMPLETION_SECTION_SELECTOR = '[data-pw="function-completion-section"]';

// ---------------------------------------------------------------------------
// Lazy-loaded sample image (read once, reused across scenarios)
// ---------------------------------------------------------------------------

let cachedSampleImageBase64: string | null = null;

const getSampleImageBase64 = (): string => {
  if (cachedSampleImageBase64 === null) {
    cachedSampleImageBase64 = readFileSync(SAMPLE_IMAGE_PATH).toString('base64');
  }
  return cachedSampleImageBase64;
};

// ---------------------------------------------------------------------------
// HITL field expectations per scenario
// ---------------------------------------------------------------------------

type HITLFieldExpectations = {
  minSections?: number; // Minimum number of parameter sections expected in the HITL card
};

type Scenario = {
  name: string;
  prompt: string;
  attachImageCount?: number;
  hitlTimeoutMs: number;
  expectFields: HITLFieldExpectations;
};

const AD_SET_INSTRUCTION = `Use an existing campaign and ad set.`;

const SCENARIOS: Scenario[] = [
  {
    name: 'image ad from AI-generated image',
    prompt:
      `Create an image ad for Shinchan's store. Generate the image with prompt "Shinchan holding a shopping bag ` +
      `with colorful products, anime style, fun vibrant background". Headline: "Shop Shinchan's Favorites!". ` +
      `Message: "Shinchan's top picks are waiting for you! Grab them now!". Link: ${DESTINATION_URL}/. Status: PAUSED. ${AD_SET_INSTRUCTION}`,
    hitlTimeoutMs: HITL_TIMEOUT_GEN_MS,
    expectFields: { minSections: 1 },
  },
  {
    name: 'image ad from provided image URL',
    prompt:
      `Create an image ad using this image: https://m.gettywallpapers.com/wp-content/uploads/2022/06/Shinchan-Wallpaper.jpg. ` +
      `Headline: "Shinchan's Cool Picks!". Message: "Check out what Shinchan loves!". Link: ${DESTINATION_URL}/. Status: PAUSED. ${AD_SET_INSTRUCTION}`,
    hitlTimeoutMs: HITL_TIMEOUT_FAST_MS,
    expectFields: { minSections: 1 },
  },
  {
    name: 'carousel ad from provided image URLs',
    prompt:
      `Create a carousel ad with 4 cards for Shinchan's store. ` +
      `Card 1: image https://m.gettywallpapers.com/wp-content/uploads/2022/06/Shinchan-Wallpaper.jpg, link ${DESTINATION_URL}/collections/all, name "Shinchan's Toys". ` +
      `Card 2: image https://m.gettywallpapers.com/wp-content/uploads/2022/06/Best-Shinchan-Wallpaper.jpg, link ${DESTINATION_URL}/collections/all, name "Shinchan's Snacks". ` +
      `Card 3: image https://m.gettywallpapers.com/wp-content/uploads/2022/06/Shinchan-Backgrounds-Desktop.jpg, link ${DESTINATION_URL}/collections/all, name "Shinchan's Caps". ` +
      `Card 4: image https://m.gettywallpapers.com/wp-content/uploads/2022/06/Shinchan-Background.jpg, link ${DESTINATION_URL}/collections/all, name "Shinchan's Specials". ` +
      `Message: "Shinchan's favorite collection — swipe to explore!". Link: ${DESTINATION_URL}/. Status: PAUSED. ${AD_SET_INSTRUCTION}`,
    hitlTimeoutMs: HITL_TIMEOUT_FAST_MS,
    expectFields: { minSections: 1 },
  },
  {
    name: 'image ad from uploaded image file',
    prompt:
      `Create an image ad using the image I've attached. Headline: "Shinchan's World!". ` +
      `Message: "Explore Shinchan's coolest picks!". Link: ${DESTINATION_URL}/. Status: PAUSED. ${AD_SET_INSTRUCTION}`,
    attachImageCount: 1,
    hitlTimeoutMs: HITL_TIMEOUT_FAST_MS,
    expectFields: { minSections: 1 },
  },
  {
    name: 'video ad from AI-generated video',
    prompt:
      `Create a video ad for Shinchan's store. Generate an image of Shinchan-themed colorful products on a fun ` +
      `background, then create a 4-second video from it, then create the ad. Headline: "Shinchan's Store is Live!". ` +
      `Message: "Watch and shop Shinchan's coolest stuff!". Link: ${DESTINATION_URL}/. Status: PAUSED. ${AD_SET_INSTRUCTION}`,
    hitlTimeoutMs: HITL_TIMEOUT_VIDEO_GEN_MS,
    expectFields: { minSections: 1 },
  },
];

export const getScenarios = (): Scenario[] => SCENARIOS;

// ---------------------------------------------------------------------------
// Image attachment — bypasses native iOS image picker
//
// The lighthouse-ios bridge (Lighthouse/Resources/bridge.js) intercepts clicks
// on `input[type="file"][accept*="image"]` and routes them to a native gallery.
// Tests can't drive the native picker reliably, so we replicate the bridge's
// own `_processNativeImages` flow: synthesise a File via DataTransfer, set it
// on the input, dispatch `change`. Same DOM mutation the bridge would do.
// ---------------------------------------------------------------------------

const attachImagesToChatInput = async (driver: Browser, count: number): Promise<void> => {
  console.log(`Attaching ${count} image(s) to chat input via DOM injection...`);
  const base64 = getSampleImageBase64();

  const result = await driver.execute(
    (b64: string, n: number, inputSelector: string) => {
      const fileInput = document.querySelector(inputSelector);
      if (!fileInput) {
        return { ok: false, error: 'image-file-input element not found in DOM' };
      }
      try {
        const binary = atob(b64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        const dt = new window.DataTransfer();
        for (let i = 0; i < n; i++) {
          const file = new window.File([bytes], `sample-${i + 1}.png`, {
            type: 'image/png',
            lastModified: Date.now(),
          });
          dt.items.add(file);
        }
        (fileInput as HTMLInputElement).files = dt.files;
        fileInput.dispatchEvent(new Event('change', { bubbles: true }));
        return { ok: true };
      } catch (e) {
        return { ok: false, error: (e as Error).message };
      }
    },
    base64,
    count,
    IMAGE_FILE_INPUT_SELECTOR
  );

  if (!result || !result.ok) {
    throw new Error(`Failed to inject images: ${(result && result.error) || 'unknown error'}`);
  }

  const preview = await driver.$(IMAGE_PREVIEW_SELECTOR);
  await preview.waitForDisplayed({ timeout: 10_000 });
  console.log(`Image preview rendered — ${count} image(s) attached`);
};

// ---------------------------------------------------------------------------
// HITL wait + assert + cancel
// ---------------------------------------------------------------------------

/**
 * Poll until a pending (non-completed) `function-confirmation-card` appears.
 * Detection is based on the cancel button being present — the HITL card labels
 * are AI-classified and not predictable, so label-based probing is unreliable.
 *
 * Returns the index of the last pending card in document order.
 */
const waitForCreateAdHITL = async (
  driver: Browser,
  timeoutMs: number,
  _expectFields: HITLFieldExpectations
): Promise<number> => {
  const findPendingCardIndex = async (): Promise<number> => {
    return await driver.execute(
      (cardSelector: string, cancelBtnSelector: string) => {
        const cards = document.querySelectorAll(cardSelector);
        for (let i = cards.length - 1; i >= 0; i--) {
          if (cards[i].querySelector(cancelBtnSelector)) {
            return i;
          }
        }
        return -1;
      },
      FUNCTION_CARD_SELECTOR,
      CANCEL_BTN_SELECTOR
    );
  };

  console.log(`Waiting for create_ad HITL (timeout: ${Math.round(timeoutMs / 1000)}s)...`);

  let pollCount = 0;
  await driver.waitUntil(
    async () => {
      pollCount++;
      // Re-establish WebView context on every poll — the SSE stream can cause
      // the context to become stale, making driver.execute throw silently.
      try {
        const idx = await findPendingCardIndex();
        // Always log card counts (total vs pending) so we can see if HITL appears in completed state
        const { totalCards, cancelBtns, completionSections } = await driver.execute(
          (cardSel: string, cancelSel: string, completionSel: string) => {
            const cards = document.querySelectorAll(cardSel);
            let cancelBtns = 0;
            let completionSections = 0;
            cards.forEach((card: any) => {
              if (card.querySelector(cancelSel)) cancelBtns++;
              if (card.querySelector(completionSel)) completionSections++;
            });
            return { totalCards: cards.length, cancelBtns, completionSections };
          },
          FUNCTION_CARD_SELECTOR,
          CANCEL_BTN_SELECTOR,
          COMPLETION_SECTION_SELECTOR
        );
        if (pollCount % 15 === 0 || totalCards > 0) {
          console.log(
            `   [poll ${pollCount}] cards=${totalCards} cancel=${cancelBtns} completed=${completionSections} pendingIdx=${idx}`
          );
        }
        return idx >= 0;
      } catch {
        if (pollCount % 15 === 0) {
          console.log(`   [poll ${pollCount}] execute threw, will retry`);
        }
        return false;
      }
    },
    {
      timeout: timeoutMs,
      interval: 2000,
      timeoutMsg: `create_ad HITL never appeared within ${timeoutMs}ms`,
    }
  );

  const cardIndex = await findPendingCardIndex();
  console.log(`create_ad HITL appeared at card index ${cardIndex}`);
  return cardIndex;
};

const assertHITLFields = async (
  driver: Browser,
  cardIndex: number,
  expect: HITLFieldExpectations
): Promise<void> => {
  const sectionCount: number = await driver.execute(
    (cardSelector: string, idx: number) => {
      const cards = document.querySelectorAll(cardSelector);
      const card = cards[idx];
      if (!card) {
        return 0;
      }
      return card.querySelectorAll('h5.parameter-label').length;
    },
    FUNCTION_CARD_SELECTOR,
    cardIndex
  );

  console.log(`HITL card #${cardIndex} has ${sectionCount} parameter section(s)`);

  const minSections = expect.minSections ?? 1;
  if (sectionCount < minSections) {
    throw new Error(
      `HITL field assertion failed — expected at least ${minSections} section(s), got ${sectionCount}`
    );
  }

  console.log('HITL field assertions passed');
};

const waitForHITLCompletion = async (driver: Browser, cardIndex: number): Promise<void> => {
  console.log(`Waiting for HITL card #${cardIndex} to auto-approve...`);

  await driver.waitUntil(
    async () => {
      return await driver.execute(
        (cardSelector: string, idx: number, completionSelector: string) => {
          const cards = document.querySelectorAll(cardSelector);
          const card = cards[idx];
          if (!card) return false;
          return !!card.querySelector(completionSelector);
        },
        FUNCTION_CARD_SELECTOR,
        cardIndex,
        COMPLETION_SECTION_SELECTOR
      );
    },
    {
      timeout: 30_000,
      interval: 500,
      timeoutMsg: `HITL card #${cardIndex} did not complete within 30s`,
    }
  );

  console.log(`HITL card #${cardIndex} approved — ad created`);
};

// ---------------------------------------------------------------------------
// Scenario runner
// ---------------------------------------------------------------------------

/**
 * Run a single scenario in a fresh chat session.
 * Caller is responsible for ensuring driver is on `/ai` (home) when invoking.
 * On exit, driver is back on `/ai` (home) so the next scenario starts clean.
 */
export const runMetaAdsCreativeScenario = async (
  driver: Browser,
  scenario: Scenario
): Promise<void> => {
  console.log(`\n>>> Scenario: ${scenario.name}`);

  await enterChatMode(driver);

  if (scenario.attachImageCount && scenario.attachImageCount > 0) {
    await attachImagesToChatInput(driver, scenario.attachImageCount);
  }

  await sendChatPrompt(driver, scenario.prompt);

  const cardIndex = await waitForCreateAdHITL(
    driver,
    scenario.hitlTimeoutMs,
    scenario.expectFields
  );

  await assertHITLFields(driver, cardIndex, scenario.expectFields);

  await waitForHITLCompletion(driver, cardIndex);

  await wait(1000);

  await exitChatMode(driver);

  await ensureBackOnAIHome(driver);

  console.log(`<<< Scenario passed: ${scenario.name}`);
};

/**
 * After exitChatMode, confirm we're back on /ai home (greeting / merchant tile
 * visible). Some chat states need an extra back press.
 */
const ensureBackOnAIHome = async (driver: Browser): Promise<void> => {
  const greetVisible = await isVisible(driver, '[data-pw="greet-hi"]');
  const merchantVisible = await isVisible(driver, '[data-pw="v2-merchant-initial"]');
  const askVisible = await isVisible(driver, '[data-pw="ask-follow-up-questions"]');

  if (greetVisible || merchantVisible || askVisible) {
    return;
  }

  console.log('AI home not visible after exit — pressing back once more');
  try {
    await clickElement(driver, '[data-pw="ai-chat-header-back-button"]');
  } catch {
    await driver.back();
  }
  await wait(2000);
};
