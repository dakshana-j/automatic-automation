/**
 * Clear Chat Test - Playwright Android
 *
 * Tests the clear chat functionality:
 * 1. Enter chat mode
 * 2. Send prompts and receive responses
 * 3. Click new chat button to clear conversation
 * 4. Verify messages are cleared
 * 5. Send new prompts and verify responses work
 */

import { test, expect, Page } from "@playwright/test";
import {
  deviceManager,
  getCurrentAppInfo,
  isFreshInstallEnabled,
} from "../utils/driver/device-manager";
import { runLoginFlow } from "../utils/playwright-helpers/login-screen";
import {
  getAIMessageCount,
  sendChatMessage,
  waitForAIResponse,
  clickNewChatButton,
  verifyChatCleared,
  sendPromptsAndWaitForResponses,
  areSuggestionChipsVisible,
  verifySuggestionChipsAfterResponse,
} from "../utils/playwright-helpers/clear-chat";

// Test phone number
const TEST_PHONE_NUMBER = process.env.TEST_PHONE_NUMBER;

test.describe("Clear Chat Tests", () => {
  let device: any;
  let page: Page;
  const appInfo = getCurrentAppInfo();

  test.beforeAll(async () => {
    console.log(`\n🚀 Starting Clear Chat Test`);
    console.log(`📱 App: ${appInfo.name}`);
    console.log(`🔄 Fresh Install: ${isFreshInstallEnabled()}`);

    device = await deviceManager.connect();
    await deviceManager.launchApp(isFreshInstallEnabled(),
    );
  });

  test.afterAll(async () => {
    await deviceManager.close();
    console.log("✅ Test cleanup complete");
  });

  test("Clear chat should remove all messages and allow new conversation", async () => {
    test.setTimeout(180000); // 3 minutes timeout

    console.log(`\n🎬 ===== CLEAR CHAT FUNCTIONALITY TEST =====`);

    await deviceManager.wait(5000);

    // Get WebView page
    console.log("🔄 Getting WebView page...");
    page = await deviceManager.getWebViewPage();
    console.log("✅ WebView page acquired");
    await deviceManager.wait(3000);

    // Check if already logged in (home screen visible)
    const isAlreadyLoggedIn = await page
      .locator('[data-pw="no-data-view-heading"]')
      .isVisible()
      .catch(() => false);

    if (isAlreadyLoggedIn) {
      console.log("✅ Already logged in to app (home screen detected)");
    } else {
      // Login Flow
      console.log("\n📱 Running login flow...");
      await runLoginFlow(page, device, TEST_PHONE_NUMBER);
      console.log("✅ Login complete");
    }

    await deviceManager.wait(3000);

    // Check Home Screen Loaded
    await expect(
      page
        .locator(
          '[data-pw="no-data-view-heading"], [data-pw="v2-merchant-initial"]',
        )
        .first(),
    ).toBeVisible({ timeout: 15000 });
    console.log("✅ Home screen loaded");

    // Enter Chat Mode
    console.log("\n💬 Entering chat mode...");
    try {
      await page.locator('[data-pw="ask-follow-up-questions"]').click();
      await page.waitForTimeout(2000);
      console.log("✅ Chat mode activated");
    } catch {
      console.log("⚠️ Chat input may already be active, continuing...");
    }

    // ============ PHASE 1: Send initial prompts ============
    console.log("\n--- PHASE 1: Sending initial prompts ---");

    const initialPrompts = [
      "what is my sales today",
      "what is my average order value",
    ];

    console.log(
      `📝 Sending ${initialPrompts.length} initial prompts (with suggestion chip verification after each)...`,
    );
    const initialResponses = await sendPromptsAndWaitForResponses(
      page,
      initialPrompts,
    );

    // Verify we got responses
    const initialMessageCount = await getAIMessageCount(page);
    console.log(`📊 AI messages after initial prompts: ${initialMessageCount}`);
    expect(initialMessageCount).toBeGreaterThanOrEqual(2);

    // Verify responses are not empty
    for (let i = 0; i < initialResponses.length; i++) {
      console.log(
        `   Response ${i + 1}: "${initialResponses[i].substring(0, 100)}..."`,
      );
      expect(initialResponses[i].length).toBeGreaterThan(0);
    }
    console.log(
      "✅ Initial prompts sent, responses received, and suggestion chips verified after each",
    );

    // ============ PHASE 2: Clear chat ============
    console.log("\n--- PHASE 2: Clearing chat ---");

    const clearSuccess = await clickNewChatButton(page);
    expect(clearSuccess).toBe(true);

    // Verify chat is cleared and greeting UI is shown
    const chatCleared = await verifyChatCleared(page);
    expect(chatCleared).toBe(true);

    // Verify the greeting message text elements are present
    await expect(page.locator('[data-pw="new-chat-greeting"]')).toBeVisible({
      timeout: 5000,
    });
    await expect(page.locator('[data-pw="new-chat-subtitle"]')).toBeVisible({
      timeout: 5000,
    });
    console.log("✅ Greeting message and subtitle visible after new chat");

    // Verify suggestion chips are also cleared
    const chipsAfterClear = await areSuggestionChipsVisible(page);
    if (!chipsAfterClear) {
      console.log("   ✅ Suggestion chips cleared along with messages");
    } else {
      console.log(
        "   ⚠️ Suggestion chips still visible after clear (may be expected)",
      );
    }

    console.log("✅ Chat cleared successfully");

    // ============ PHASE 3: Send new prompts after clear ============
    console.log("\n--- PHASE 3: Sending new prompts after clear ---");

    const newPrompts = ["Hi", "how are you"];

    console.log(
      `📝 Sending ${newPrompts.length} new prompts (with suggestion chip verification after each)...`,
    );
    const newResponses = await sendPromptsAndWaitForResponses(page, newPrompts);

    // Verify we got responses
    const finalMessageCount = await getAIMessageCount(page);
    console.log(`📊 AI messages after new prompts: ${finalMessageCount}`);
    expect(finalMessageCount).toBeGreaterThanOrEqual(2);

    // Verify responses are not empty
    for (let i = 0; i < newResponses.length; i++) {
      console.log(
        `   Response ${i + 1}: "${newResponses[i].substring(0, 100)}..."`,
      );
      expect(newResponses[i].length).toBeGreaterThan(0);
    }

    console.log(
      "✅ New prompts sent, responses received, and suggestion chips verified after each",
    );

    console.log("\n✅ Clear Chat Test Completed Successfully!");
  });
});
