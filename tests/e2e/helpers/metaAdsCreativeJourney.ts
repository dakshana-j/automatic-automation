/**
 * Meta Ads Creative Journey — Android port of
 *   lighthouse-ios/tests/sanity/helpers/meta-ads-creative-helpers.ts (BZ-2810)
 * which itself ports lighthouse/tests/routes/ai/metaAdsCreativeJourney.ts (BZ-2419).
 *
 * Five scenarios all converging on the `create_ad` HITL confirmation card,
 * verifying that the meta-ads-server `create_ad` tool is reachable from every
 * input modality:
 *   1. AI-generated image  -> Meta image ad
 *   2. Provided image URL  -> Meta image ad
 *   3. Provided image URLs -> Meta carousel ad (4 cards)
 *   4. Uploaded image file -> Meta image ad
 *   5. AI-generated video  -> Meta video ad
 *
 * Each scenario lets the HITL auto-approve (10-second countdown) so a real
 * ad is created on the test merchant's Meta account. All ads are created with
 * `Status: PAUSED` so they are never live.
 *
 * Image attachment uses Playwright's `setInputFiles`, which writes directly to
 * the `<input data-pw="image-file-input">` element via DevTools protocol — this
 * bypasses `WebChromeClient.onShowFileChooser` entirely (no system gallery is
 * launched), which is the same end result as iOS's DataTransfer DOM injection.
 */

import { expect, type Locator, type Page } from '@playwright/test';
import * as path from 'path';
import { sendChatMessage } from '../../hitl/helpers/chatActions';
import { getHITLConfirmationId } from '../../hitl/helpers/hitlActions';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const DESTINATION_URL = 'https://breeze-shinchan-store.myshopify.com';

const SAMPLE_IMAGE_PATH = path.resolve(process.cwd(), 'tests/data/sample-ad-image.png');

const HITL_TIMEOUT_FAST_MS = 180_000;
const HITL_TIMEOUT_GEN_MS = 360_000;
const HITL_TIMEOUT_VIDEO_GEN_MS = 420_000;

const HITL_COMPLETION_TIMEOUT_MS = 30_000;

const FUNCTION_CARD_SELECTOR = '[data-pw="function-confirmation-card"]';
const IMAGE_FILE_INPUT_SELECTOR = 'input[type="file"][data-pw="image-file-input"]';
const IMAGE_PREVIEW_SELECTOR = '[data-pw="compact-images-preview"]';
const COMPLETION_SECTION_SELECTOR = '[data-pw="function-completion-section"]';

// ---------------------------------------------------------------------------
// HITL field expectations per scenario
// ---------------------------------------------------------------------------

type HITLFieldExpectations = {
  /** Minimum number of `h5.parameter-label` sections expected in the HITL card. */
  minSections?: number;
};

export type Scenario = {
  name: string;
  prompt: string;
  attachImageCount?: number;
  hitlTimeoutMs: number;
  expectFields: HITLFieldExpectations;
};

const AD_SET_INSTRUCTION = 'Use an existing campaign and ad set.';

const SCENARIOS: Scenario[] = [
  {
    name: 'image ad from AI-generated image',
    prompt:
      `Create an image ad for Shinchan's store. Generate the image with prompt "Shinchan holding a shopping bag ` +
      `with colorful products, anime style, fun vibrant background". Headline: "Shop Shinchan's Favorites!". ` +
      `Message: "Shinchan's top picks are waiting for you! Grab them now!". Link: ${DESTINATION_URL}/. Status: PAUSED. ${AD_SET_INSTRUCTION}`,
    hitlTimeoutMs: HITL_TIMEOUT_GEN_MS,
    expectFields: { minSections: 1 }
  },
  {
    name: 'image ad from provided image URL',
    prompt:
      `Create an image ad using this image: https://m.gettywallpapers.com/wp-content/uploads/2022/06/Shinchan-Wallpaper.jpg. ` +
      `Headline: "Shinchan's Cool Picks!". Message: "Check out what Shinchan loves!". Link: ${DESTINATION_URL}/. Status: PAUSED. ${AD_SET_INSTRUCTION}`,
    hitlTimeoutMs: HITL_TIMEOUT_FAST_MS,
    expectFields: { minSections: 1 }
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
    expectFields: { minSections: 1 }
  },
  {
    name: 'image ad from uploaded image file',
    prompt:
      `Create an image ad using the image I've attached. Headline: "Shinchan's World!". ` +
      `Message: "Explore Shinchan's coolest picks!". Link: ${DESTINATION_URL}/. Status: PAUSED. ${AD_SET_INSTRUCTION}`,
    attachImageCount: 1,
    hitlTimeoutMs: HITL_TIMEOUT_FAST_MS,
    expectFields: { minSections: 1 }
  },
  {
    name: 'video ad from AI-generated video',
    prompt:
      `Create a video ad for Shinchan's store. Generate an image of Shinchan-themed colorful products on a fun ` +
      `background, then create a 4-second video from it, then create the ad. Headline: "Shinchan's Store is Live!". ` +
      `Message: "Watch and shop Shinchan's coolest stuff!". Link: ${DESTINATION_URL}/. Status: PAUSED. ${AD_SET_INSTRUCTION}`,
    hitlTimeoutMs: HITL_TIMEOUT_VIDEO_GEN_MS,
    expectFields: { minSections: 1 }
  }
];

export const getScenarios = (): Scenario[] => SCENARIOS;

// ---------------------------------------------------------------------------
// Image attachment — bypasses native gallery picker
// ---------------------------------------------------------------------------

/**
 * Attach `count` copies of `tests/data/sample-ad-image.png` to the chat input
 * via `setInputFiles`. This writes directly to the input element through the
 * DevTools protocol, so `WebChromeClient.onShowFileChooser` is never invoked
 * and no system gallery is launched.
 */
const attachImagesToChatInput = async (page: Page, count: number): Promise<void> => {
  console.log(`   📎 Attaching ${count} image(s) via setInputFiles...`);

  const fileInput = page.locator(IMAGE_FILE_INPUT_SELECTOR);
  const filePaths = Array.from({ length: count }, () => SAMPLE_IMAGE_PATH);
  await fileInput.setInputFiles(filePaths);

  const preview = page.locator(IMAGE_PREVIEW_SELECTOR);
  await expect(preview).toBeVisible({ timeout: 10_000 });
  console.log(`   ✅ Image preview rendered — ${count} image(s) attached`);
};

// ---------------------------------------------------------------------------
// HITL completion (auto-approve countdown)
// ---------------------------------------------------------------------------

const findHITLByConfirmationId = async (
  page: Page,
  confirmationId: string
): Promise<Locator> => {
  const card = page.locator(
    `${FUNCTION_CARD_SELECTOR}[data-confirmation-id="${confirmationId}"]`
  );
  await expect(card).toBeVisible({ timeout: 5_000 });
  return card;
};

/**
 * Assert that the HITL card has at least the expected number of parameter
 * sections (`h5.parameter-label`). Section labels themselves are AI-classified
 * and not predictable across runs, so we only count, mirroring iOS.
 */
const assertHITLFields = async (
  hitlCard: Locator,
  expect_: HITLFieldExpectations
): Promise<void> => {
  const sectionCount = await hitlCard.locator('h5.parameter-label').count();
  console.log(`   📋 HITL card has ${sectionCount} parameter section(s)`);

  const minSections = expect_.minSections ?? 1;
  if (sectionCount < minSections) {
    throw new Error(
      `HITL field assertion failed — expected at least ${minSections} section(s), got ${sectionCount}`
    );
  }
};

/**
 * Poll for a NEW pending `create_ad` HITL card up to `timeoutMs`.
 *
 * Mirrors iOS's `waitForCreateAdHITL`: detect a card by the presence of a
 * confirm/cancel button (i.e. it hasn't auto-approved yet) and an unseen
 * confirmation ID. Long-running tools (image gen, video gen) make the AI's
 * intermediate "I'll generate the image…" message look stable for ~30s
 * before the actual HITL appears, so we deliberately avoid response-text
 * stability detection — just wait for the DOM to show the card.
 */
const waitForCreateAdHITL = async (
  page: Page,
  previousHitlId: string | null,
  timeoutMs: number
): Promise<string> => {
  console.log(`   ⏳ Waiting for create_ad HITL (up to ${Math.round(timeoutMs / 1000)}s)...`);

  const startTime = Date.now();
  const pollInterval = 2_000;
  let pollCount = 0;

  while (Date.now() - startTime < timeoutMs) {
    pollCount++;
    const newId = await page.evaluate(
      ({ cardSel, confirmSel, prevId }) => {
        const cards = document.querySelectorAll(cardSel);
        for (let i = cards.length - 1; i >= 0; i--) {
          const card = cards[i];
          const id = card.getAttribute('data-confirmation-id');
          if (!id || id === prevId) continue;
          if (card.querySelector(confirmSel)) {
            return id;
          }
        }
        return null;
      },
      {
        cardSel: FUNCTION_CARD_SELECTOR,
        confirmSel: '[data-pw="confirm-btn"]',
        prevId: previousHitlId
      }
    );

    if (newId) {
      const elapsed = Date.now() - startTime;
      console.log(`   🔘 HITL appeared after ${Math.round(elapsed / 1000)}s (poll #${pollCount}, id: ${newId.substring(0, 20)}...)`);
      return newId;
    }

    if (pollCount % 15 === 0) {
      console.log(`   …still waiting (${Math.round((Date.now() - startTime) / 1000)}s elapsed, poll #${pollCount})`);
    }
    await page.waitForTimeout(pollInterval);
  }

  throw new Error(`create_ad HITL never appeared within ${timeoutMs}ms`);
};

/**
 * Wait for the HITL card to auto-approve via the 10-second countdown built
 * into `FunctionConfirmationCard.svelte`. Completion is signalled by the
 * `function-completion-section` element appearing inside the card.
 */
const waitForHITLCompletion = async (
  hitlCard: Locator,
  scenarioName: string
): Promise<void> => {
  console.log(`   ⏳ Waiting for HITL auto-approve countdown (up to ${HITL_COMPLETION_TIMEOUT_MS / 1000}s)...`);

  const completion = hitlCard.locator(COMPLETION_SECTION_SELECTOR);
  await expect(completion).toBeVisible({ timeout: HITL_COMPLETION_TIMEOUT_MS });

  console.log(`   ✅ HITL auto-approved — ad created for "${scenarioName}"`);
};

// ---------------------------------------------------------------------------
// Scenario runner
// ---------------------------------------------------------------------------

/**
 * Run a single scenario: optionally attach images, send the prompt, wait for
 * the `create_ad` HITL card, assert its shape, then wait for auto-approve
 * completion. Each scenario uses a fresh chat session — `chatStore.clearHistory()`
 * runs on every send, and a new `conversationId` is generated, so message
 * isolation is automatic.
 */
export const runMetaAdsCreativeScenario = async (
  page: Page,
  scenario: Scenario
): Promise<void> => {
  console.log(`\n>>> Scenario: ${scenario.name}`);

  // Start a fresh chat session — mirrors iOS's exitChatMode/enterChatMode between
  // scenarios. The `new-chat-button` in the chat header invokes handleNewChat
  // which clears chatStore and generates a new conversationId, guaranteeing
  // each scenario runs with completely isolated conversation state.
  //
  // Click via dispatchEvent — Android WebView reports viewport bounds that
  // don't match the rendered layout, so `click()` and even `click({force:true})`
  // both fail with "outside of viewport". A synthetic click event bypasses
  // viewport/positional checks entirely and triggers the same handler.
  const newChatBtn = page.locator('[data-pw="new-chat-button"]').first();
  if ((await newChatBtn.count()) > 0 && (await newChatBtn.isVisible())) {
    console.log('   🆕 Resetting conversation via new-chat-button');
    // The data-pw is on a wrapper <div>; the actual <button> inside is what
    // carries the on:click handler. Dispatch the event on the inner button.
    const innerBtn = newChatBtn.locator('button').first();
    if ((await innerBtn.count()) > 0) {
      await innerBtn.dispatchEvent('click');
    } else {
      await newChatBtn.dispatchEvent('click');
    }
    await page.waitForTimeout(1500);
  }

  const previousHitlId = await getHITLConfirmationId(page);

  if (scenario.attachImageCount && scenario.attachImageCount > 0) {
    await attachImagesToChatInput(page, scenario.attachImageCount);
  }

  await sendChatMessage(page, scenario.prompt);

  const newHitlId = await waitForCreateAdHITL(page, previousHitlId, scenario.hitlTimeoutMs);

  const hitlCard = await findHITLByConfirmationId(page, newHitlId);
  await assertHITLFields(hitlCard, scenario.expectFields);
  await waitForHITLCompletion(hitlCard, scenario.name);

  // Settle window — let the AI finish its post-approval follow-up message
  // (the model usually streams a "Ad created!" summary after the HITL completes)
  // and let the Meta API call fully resolve before we reset the conversation
  // for the next scenario. Without this, clicking new-chat-button can race
  // with the still-streaming AI response and leave the next conversation in
  // an unclean state.
  console.log('   ⏸ Settling for 30s before next scenario...');
  await page.waitForTimeout(30_000);

  console.log(`<<< Scenario passed: ${scenario.name}`);
};
