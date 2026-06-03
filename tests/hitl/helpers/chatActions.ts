/**
 * Chat Actions Helper
 * 
 * Core chat interaction utilities for HITL testing.
 * Provides functions to count messages, send messages, and capture AI responses.
 */

import { expect, type Page } from '@playwright/test';

const SELECTORS = {
  chatInput: '[data-pw="ask-follow-up-questions"]',
  sendButton: '[data-pw="send-text"]',
  aiMessage: '[data-pw="ai-chat-message-assistant"]',
};


export async function getAIMessageCount(page: Page): Promise<number> {
  const chatMessages = page.locator(SELECTORS.aiMessage);
  return await chatMessages.count();
}

export async function sendChatMessage(page: Page, message: string): Promise<void> {
  console.log(`   📤 Sending chat message: "${message}"`);

  const chatInput = page.locator(SELECTORS.chatInput);
  
  // Wait for input to be enabled (not in "Processing..." state)
  // page.waitForFunction is not available on iOS proxy — poll via evaluate instead
  console.log(`   ⏳ Waiting for chat input to be enabled...`);
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    const ready = await (page as any).evaluate((selector: string) => {
      const el = document.querySelector(selector);
      if (!(el instanceof HTMLTextAreaElement)) return false;
      return !el.disabled && el.placeholder !== 'Processing...';
    }, SELECTORS.chatInput);
    if (ready) break;
    await page.waitForTimeout(500);
  }

  if (Date.now() >= deadline) {
    throw new Error('Chat input did not become enabled within 60s');
  }
  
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

interface StreamingResult {
  responseText: string;
  hitlDetected: boolean;
  hitlConfirmationId: string | null;
}

/**
 * Helper function to check for new HITL card with confirm button
 * Returns the HITL info if found, null otherwise
 */
async function checkForNewHITL(
  page: Page,
  previousHitlId: string | null
): Promise<{ confirmationId: string; cardIndex: number; cardCount: number } | null> {
  const hitlCards = page.locator('[data-pw="function-confirmation-card"]');
  const cardCount = await hitlCards.count();
  
  for (let i = 0; i < cardCount; i++) {
    const hitlCard = hitlCards.nth(i);
    const isVisible = await hitlCard.isVisible();

    if (!isVisible) continue;

    const confirmBtn = page.locator('[data-pw="function-confirmation-card"] [data-pw="confirm-btn"]').nth(i);
    const hasConfirmBtn = await confirmBtn.isVisible();
    const confirmationId = await hitlCard.getAttribute('data-confirmation-id');
    
    if (hasConfirmBtn && confirmationId && confirmationId !== previousHitlId) {
      return { confirmationId, cardIndex: i, cardCount };
    }
  }
  
  return null;
}

/**
 * @param page 
 * @param previousCount 
 * @param previousHitlId 
 * @param timeout 
 * @returns 
 */
export async function captureStreamingResponseWithHITL(
  page: Page,
  previousCount: number,
  previousHitlId: string | null = null,
  timeout: number = 30000
): Promise<StreamingResult> {
  const startTime = Date.now();
  let lastText = '';
  let stableCount = 0;
  const checkInterval = 400;
  const requiredStableChecks = 2;
  const hitlWaitSeconds = 15;

  console.log(`   🔍 Waiting for AI response (watching for HITL)...`);

  while (Date.now() - startTime < timeout) {
    // Check for new HITL during streaming
    const hitlResult = await checkForNewHITL(page, previousHitlId);
    if (hitlResult) {
      console.log(`   🔘 NEW HITL DETECTED! (card ${hitlResult.cardIndex + 1}/${hitlResult.cardCount}, ID: ${hitlResult.confirmationId.substring(0, 20)}...)`);
      return {
        responseText: lastText || 'HITL detected',
        hitlDetected: true,
        hitlConfirmationId: hitlResult.confirmationId
      };
    }

    const chatMessages = page.locator(SELECTORS.aiMessage);
    const currentCount = await chatMessages.count();

    if (currentCount > previousCount) {
      const latestMessage = chatMessages.nth(currentCount - 1);
      let currentText = '';

      try {
        currentText = (await latestMessage.textContent()) || '';
        currentText = currentText.trim();

        // Clean up thinking/processing prefixes
        currentText = currentText
          .replace(/^(thinking|processing|loading)\.{0,3}\s*/i, '')
          .trim();
      } catch {
        // Message still rendering
      }

      // Skip if still in loading state
      const textLower = currentText.toLowerCase();
      if (textLower.includes('thinking') || textLower.includes('processing') || 
          textLower.includes('loading') || currentText.length < 10) {
        await page.waitForTimeout(checkInterval);
        continue;
      }

      // Check if response looks like LLM is still working (will continue after API call)
      const looksIncomplete = 
        textLower.includes('let me check') ||
        textLower.includes('let me first check') ||
        textLower.includes('checking') ||
        textLower.includes('looking up') ||
        textLower.includes('fetching') ||
        textLower.includes('retrieving') ||
        textLower.includes('one moment') ||
        textLower.includes('please wait') ||
        textLower.includes('i\'ll check') ||
        textLower.includes('i will check');

      // Check stability
      if (currentText === lastText && currentText.length > 0) {
        stableCount++;

        // For complete-looking responses, require fewer checks
        // But if response looks incomplete (LLM checking something), require MORE checks
        const looksComplete =
          (currentText.endsWith('.') || currentText.endsWith('?') || currentText.endsWith('!')) &&
          currentText.length > 30 &&
          !looksIncomplete;

        // If LLM is checking/fetching something, wait much longer for response to continue
        const requiredChecks = looksIncomplete ? 15 : (looksComplete ? 2 : requiredStableChecks);

        if (stableCount >= requiredChecks) {
  
          console.log(`   📝 Response stable, waiting for HITL (up to ${hitlWaitSeconds}s)...`);
          
          // Wait up to hitlWaitSeconds for HITL to appear after response stabilizes
          let responseContinued = false;
          for (let waitSec = 0; waitSec < hitlWaitSeconds; waitSec++) {
            await page.waitForTimeout(1000);
            
            // Also check if response text changed (LLM continued after API call)
            const latestMsg = chatMessages.nth(currentCount - 1);
            const updatedText = ((await latestMsg.textContent()) || '').trim();
            if (updatedText !== currentText && updatedText.length > currentText.length) {
              console.log(`   📝 Response continued after pause (${updatedText.length} chars now)`);
              lastText = updatedText;
              stableCount = 0;
              responseContinued = true;
              break; // Go back to main loop to continue capturing
            }
            
            const hitlResult = await checkForNewHITL(page, previousHitlId);
            if (hitlResult) {
              console.log(`   🔘 HITL appeared after ${waitSec + 1}s! (card ${hitlResult.cardIndex + 1}/${hitlResult.cardCount}, ID: ${hitlResult.confirmationId.substring(0, 20)}...)`);
              return {
                responseText: updatedText || currentText,
                hitlDetected: true,
                hitlConfirmationId: hitlResult.confirmationId
              };
            }
          }
          
          // If response continued, go back to main loop to keep capturing
          if (responseContinued) {
            continue;
          }
          
          console.log(`   ⏱️ No new HITL appeared after ${hitlWaitSeconds}s wait`);
          const elapsed = Date.now() - startTime;
          console.log(`   ✅ Response captured (${elapsed}ms, ${currentText.length} chars)`);
          return {
            responseText: currentText,
            hitlDetected: false,
            hitlConfirmationId: null
          };
        }
      } else {
        stableCount = 0;
      }

      lastText = currentText;
    }

    await page.waitForTimeout(checkInterval);
  }

  console.log(`   ⚠️ Response timeout (captured ${lastText.length} chars)`);
  return {
    responseText: lastText,
    hitlDetected: false,
    hitlConfirmationId: null
  };
}

/**
 * Simple response capture without HITL watching (for follow-ups)
 */
export async function captureNewAIResponse(
  page: Page,
  previousCount: number,
  timeout: number = 30000
): Promise<string> {
  const result = await captureStreamingResponseWithHITL(page, previousCount, null, timeout);
  return result.responseText;
}
