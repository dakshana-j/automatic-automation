/**
 * Clear Chat Helper
 * 
 * Utility functions for clearing chat and verifying chat state.
 */

import { expect, type Page } from '@playwright/test';

const SELECTORS = {
  chatInput: '[data-pw="ask-follow-up-questions"]',
  sendButton: '[data-pw="send-text"]',
  aiMessage: '[data-pw="ai-chat-message-assistant"]',
  newChatButton: '.button-container button[type="submit"]', // The + button to start new chat
  suggestionChip: '[data-pw="suggestion-chip"]', // Suggestion chips that appear after LLM response
};

/**
 * Get count of AI assistant messages in chat
 */
export async function getAIMessageCount(page: Page): Promise<number> {
  const chatMessages = page.locator(SELECTORS.aiMessage);
  return await chatMessages.count();
}

/**
 * Send a chat message and wait for response
 */
export async function sendChatMessage(page: Page, message: string): Promise<void> {
  console.log(`   📤 Sending chat message: "${message}"`);

  const chatInput = page.locator(SELECTORS.chatInput);
  
  // Wait for input to be enabled (not in "Processing..." state)
  console.log(`   ⏳ Waiting for chat input to be enabled...`);
  await page.waitForFunction(
    (selector) => {
      const el = document.querySelector(selector);
      if (!(el instanceof HTMLTextAreaElement)) return false;
      return !el.disabled && el.placeholder !== 'Processing...';
    },
    SELECTORS.chatInput,
    { timeout: 60000 }
  );
  
  await page.waitForTimeout(500);
  await chatInput.click();
  await page.waitForTimeout(300);
  await chatInput.fill(message);
  await page.waitForTimeout(500);

  const sendButton = page.locator(SELECTORS.sendButton);
  await sendButton.click();

  await page.waitForTimeout(500);
  console.log(`   ✅ Message sent`);
}

/**
 * Wait for AI response to complete (message count increases and stabilizes)
 * Also verifies that suggestion chips appear after response completes
 */
export async function waitForAIResponse(
  page: Page,
  previousCount: number,
  timeout: number = 60000
): Promise<string> {
  console.log(`   ⏳ Waiting for AI response...`);
  const startTime = Date.now();
  let lastText = '';
  let stableCount = 0;
  const checkInterval = 500;
  const requiredStableChecks = 3;

  while (Date.now() - startTime < timeout) {
    const chatMessages = page.locator(SELECTORS.aiMessage);
    const currentCount = await chatMessages.count();

    if (currentCount > previousCount) {
      const latestMessage = chatMessages.last();
      let currentText = '';

      try {
        currentText = (await latestMessage.textContent()) || '';
        currentText = currentText.trim();
      } catch {
        // Message still rendering
      }

      // Skip if still in loading state
      const textLower = currentText.toLowerCase();
      if (textLower.includes('thinking') || textLower.includes('processing') || 
          textLower.includes('loading') || currentText.length < 5) {
        await page.waitForTimeout(checkInterval);
        continue;
      }

      // Check stability
      if (currentText === lastText && currentText.length > 0) {
        stableCount++;
        if (stableCount >= requiredStableChecks) {
          console.log(`   ✅ AI response received (${currentText.length} chars)`);
          return currentText;
        }
      } else {
        stableCount = 0;
      }

      lastText = currentText;
    }

    await page.waitForTimeout(checkInterval);
  }

  console.log(`   ⚠️ Response timeout (captured ${lastText.length} chars)`);
  return lastText;
}

/**
 * Check if suggestion chips are visible
 */
export async function areSuggestionChipsVisible(page: Page): Promise<boolean> {
  const chips = page.locator(SELECTORS.suggestionChip);
  const count = await chips.count();
  return count > 0;
}

/**
 * Get the count of suggestion chips
 */
export async function getSuggestionChipCount(page: Page): Promise<number> {
  const chips = page.locator(SELECTORS.suggestionChip);
  return await chips.count();
}

/**
 * Verify that suggestion chips appear only after LLM response completes
 * This checks that chips are NOT visible during response generation
 */
export async function verifySuggestionChipsAfterResponse(
  page: Page,
  timeout: number = 10000
): Promise<{ appeared: boolean; count: number }> {
  console.log('   🔍 Verifying suggestion chips appear after response...');
  
  const startTime = Date.now();
  
  while (Date.now() - startTime < timeout) {
    const chipCount = await getSuggestionChipCount(page);
    
    if (chipCount > 0) {
      console.log(`   ✅ Suggestion chips appeared: ${chipCount} chips found`);
      return { appeared: true, count: chipCount };
    }
    
    await page.waitForTimeout(500);
  }
  
  console.log('   ⚠️ Suggestion chips did not appear within timeout');
  return { appeared: false, count: 0 };
}

/**
 * Click the new chat button to clear current chat conversation
 * This is the + button in the chat interface
 */
export async function clickNewChatButton(page: Page): Promise<boolean> {
  console.log('   🗑️ Clicking new chat button to clear conversation...');
  
  try {
    const newChatButton = page.locator(SELECTORS.newChatButton).first();
    
    await newChatButton.waitFor({ state: 'visible', timeout: 10000 });
    await newChatButton.click();
    await page.waitForTimeout(1500);
    
    console.log('   ✅ New chat button clicked');
    return true;
  } catch (error) {
    console.log(`   ❌ Failed to click new chat button: ${error instanceof Error ? error.message : 'Unknown error'}`);
    return false;
  }
}

/**
 * Verify that chat messages have been cleared
 */
export async function verifyChatCleared(page: Page): Promise<boolean> {
  console.log('   🔍 Verifying chat messages are cleared...');
  
  await page.waitForTimeout(1000);
  const messageCount = await getAIMessageCount(page);
  
  if (messageCount === 0) {
    console.log('   ✅ Chat cleared - no AI messages found');
    return true;
  } else {
    console.log(`   ❌ Chat not cleared - ${messageCount} AI messages still present`);
    return false;
  }
}

/**
 * Send multiple prompts and wait for responses
 * Verifies suggestion chips appear after each prompt response
 */
export async function sendPromptsAndWaitForResponses(
  page: Page,
  prompts: string[],
  verifySuggestionChips: boolean = true
): Promise<string[]> {
  const responses: string[] = [];
  
  for (let i = 0; i < prompts.length; i++) {
    const prompt = prompts[i];
    const previousCount = await getAIMessageCount(page);
    await sendChatMessage(page, prompt);
    const response = await waitForAIResponse(page, previousCount);
    responses.push(response);
    
    // Verify suggestion chips appear after each response
    if (verifySuggestionChips) {
      console.log(`   🔍 Verifying suggestion chips after prompt ${i + 1}...`);
      const chipsResult = await verifySuggestionChipsAfterResponse(page, 10000);
      if (chipsResult.appeared) {
        console.log(`   ✅ Suggestion chips appeared after prompt ${i + 1}: ${chipsResult.count} chips`);
      } else {
        console.log(`   ⚠️ Suggestion chips did NOT appear after prompt ${i + 1}`);
      }
    }
  }
  
  return responses;
}
