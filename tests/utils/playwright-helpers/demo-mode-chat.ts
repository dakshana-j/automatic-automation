/**
 * Demo Mode Chat Helpers
 *
 * Contains validation logic for demo mode chat testing
 * Used for testing chat functionality in logged-out state (sample data mode)
 */

import { Page, expect, type Locator } from '@playwright/test';
import * as path from 'path';
import * as fs from 'fs';
import { fileURLToPath } from 'url';
import { sendChatPrompt, waitForAIResponse } from '../../sanity/helpers/chat-validation-helpers.js';

// Load prompts from JSON file (ES module compatible)
// @ts-ignore - import.meta works at runtime with Playwright's ESM loader
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const promptsPath = path.join(__dirname, '../../data/demo-mode-prompts.json');
const demoModePromptsData = JSON.parse(fs.readFileSync(promptsPath, 'utf-8'));

export interface PromptTest {
  prompt: string;
  followUp: string | null;
  expectedKeywords: string[];
  regexPatterns?: string[];
  description: string;
  requireFollowUp?: boolean;
}

export interface PromptResult {
  prompt: string;
  description: string;
  passed: boolean;
  reason: string;
  responseLength: number;
  responseTime: number;
}

// ============================================
// DEMO MODE PROMPTS DATA (loaded from JSON)
// ============================================

export const DEMO_MODE_PROMPTS: PromptTest[] = demoModePromptsData.prompts as PromptTest[];

// ============================================
// RESPONSE DETECTION HELPERS
// ============================================

/**
 * Detects if a response is out of context (LLM cannot answer)
 */
export function isOutOfContext(responseText: string): boolean {
  const lowerText = responseText.toLowerCase();

  const outOfContextPatterns = [
    'cannot',
    'unable',
    "don't know",
    'not able',
    'do not have access',
    'outside my scope',
    'not designed to',
    'lack the capability',
    'apologies',
    'blocked by policy rules'
  ];

  return outOfContextPatterns.some((pattern) => lowerText.includes(pattern));
}

/**
 * Detects if a response contains a counter question
 */
export function isCounterQuestion(responseText: string): boolean {
  const lowerText = responseText.toLowerCase();

  if (!responseText.includes('?')) {
    return false;
  }

  const questionPatterns = [
    'which',
    'what',
    'when',
    'where',
    'who',
    'how',
    'would you like',
    'do you mean',
    'can you clarify',
    'could you clarify',
    'please specify',
    'could you provide',
    'are you asking',
    'do you want',
    'could you please specify',
    'i need to know',
    'i need data',
    'if you can provide',
    'i need to verify',
    'if you can share',
    'could you specify'
  ];

  return questionPatterns.some((pattern) => lowerText.includes(pattern));
}

/**
 * Checks if text indicates a loading state
 */
function isLoadingState(text: string): boolean {
  const lowerText = text.toLowerCase().trim();
  const loadingIndicators = [
    'thinking',
    'loading',
    'processing',
    'analyzing',
    'please wait',
    '...',
    'generating'
  ];

  return loadingIndicators.some(
    (indicator) => lowerText === indicator || lowerText.startsWith(indicator)
  );
}

// ============================================
// CORE FUNCTIONS
// ============================================

/**
 * Send a query in the chat input
 */
export async function sendQuery(page: Page, query: string): Promise<void> {
  const inputField = page.locator('[data-pw="ask-follow-up-questions"]');
  await expect(inputField).toBeVisible();
  await expect(inputField).toBeEnabled();

  await inputField.fill(query);

  const sendButton = page.locator('[data-pw="send-text"]');
  await expect(sendButton).toBeVisible();
  await sendButton.click();
}

/**
 * Wait for complete AI response with stability check
 */
export async function waitForCompleteResponse(responseElement: Locator): Promise<string> {
  let responseText = '';
  let previousText = '';
  let stableCount = 0;
  const maxAttempts = 40;
  const stabilityThreshold = 5;
  const pollInterval = 250;
  const minWaitBeforeStability = 500;

  const startTime = Date.now();

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    responseText = (await responseElement.textContent()) || '';
    const elapsedTime = Date.now() - startTime;

    if (responseText.length === 0) {
      await responseElement.page().waitForTimeout(pollInterval);
      continue;
    }

    if (isLoadingState(responseText)) {
      stableCount = 0;
      previousText = responseText;
      await responseElement.page().waitForTimeout(pollInterval);
      continue;
    }

    if (elapsedTime < minWaitBeforeStability) {
      previousText = responseText;
      await responseElement.page().waitForTimeout(pollInterval);
      continue;
    }

    if (responseText === previousText) {
      stableCount++;
      if (stableCount >= stabilityThreshold) {
        break;
      }
    } else {
      stableCount = 0;
    }

    previousText = responseText;
    await responseElement.page().waitForTimeout(pollInterval);
  }

  return responseText;
}

/**
 * Validate response against expected keywords and regex patterns
 */
export function validateResponse(
  responseText: string,
  expectedKeywords: string[],
  regexPatterns: string[] = [],
  testDescription: string
): { passed: boolean; reason: string } {
  // Verify response is not empty
  if (!responseText || responseText.length === 0) {
    return { passed: false, reason: 'Response is empty' };
  }

  // Check if response is out of context
  if (isOutOfContext(responseText)) {
    console.log(`⚠ Warning: Response for '${testDescription}' appears to be out of context`);
    console.log(`Response: "${responseText.substring(0, 200)}..."`);
  }

  const lowerResponse = responseText.toLowerCase();

  // Check for expected keywords (ALL must match)
  const matchedKeywords = expectedKeywords.filter((word) =>
    lowerResponse.includes(word.toLowerCase())
  );
  const missingKeywords = expectedKeywords.filter((word) =>
    !lowerResponse.includes(word.toLowerCase())
  );

  if (missingKeywords.length > 0) {
    return {
      passed: false,
      reason: `Missing keywords: [${missingKeywords.join(', ')}]`
    };
  }

  // Validate regex patterns if provided (at least one must match)
  if (regexPatterns && regexPatterns.length > 0) {
    const regexList = regexPatterns.map((pattern) => new RegExp(pattern, 'i'));
    const regexMatched = regexList.some((regex) => regex.test(lowerResponse));

    if (!regexMatched) {
      return {
        passed: false,
        reason: 'No regex pattern matched expected formats'
      };
    }
    console.log(`✓ '${testDescription}' → Regex pattern matched`);
  }

  console.log(`✓ ${testDescription} passed - Response validated`);
  console.log(`Final response length: ${responseText.length} characters\n`);

  return { passed: true, reason: `Matched keywords: [${matchedKeywords.join(', ')}]` };
}

/**
 * Test a single prompt with optional follow-up handling
 */
export async function testDemoPrompt(page: Page, promptTest: PromptTest): Promise<PromptResult> {
  const startTime = Date.now();
  const { prompt, followUp, expectedKeywords, regexPatterns, description, requireFollowUp } =
    promptTest;

  console.log(`\n🧪 Testing: ${description}`);
  console.log(`   Prompt: "${prompt}"`);

  try {
    const responseIndex = await sendChatPrompt(page, prompt);
    await waitForAIResponse(page, 60000, responseIndex);
    const aiResponse = page.locator('[data-pw="ai-chat-message-assistant"]').nth(responseIndex);
    await expect(aiResponse).toBeVisible({ timeout: 30000 });
    let responseText = await waitForCompleteResponse(aiResponse);

    // Handle follow-up if required and response is a question
    if (requireFollowUp !== false && followUp) {
      const isQuestion = isCounterQuestion(responseText);

      if (isQuestion) {
        console.log(`   → Follow-up detected, sending: "${followUp}"`);
        const followUpResponseIndex = await sendChatPrompt(page, followUp);
        await waitForAIResponse(page, 60000, followUpResponseIndex);
        const finalResponse = page.locator('[data-pw="ai-chat-message-assistant"]').nth(followUpResponseIndex);
        await expect(finalResponse).toBeVisible({ timeout: 30000 });
        responseText = await waitForCompleteResponse(finalResponse);
      }
    }

    const responseTime = Date.now() - startTime;
    const validationResult = validateResponse(
      responseText,
      expectedKeywords,
      regexPatterns || [],
      description
    );

    return {
      prompt,
      description,
      passed: validationResult.passed,
      reason: validationResult.reason,
      responseLength: responseText.length,
      responseTime
    };
  } catch (error) {
    const responseTime = Date.now() - startTime;
    return {
      prompt,
      description,
      passed: false,
      reason: error instanceof Error ? error.message : 'Unknown error',
      responseLength: 0,
      responseTime
    };
  }
}

/**
 * Execute all demo prompts and collect results
 */
export async function executeAllDemoPrompts(
  page: Page,
  prompts: PromptTest[] = DEMO_MODE_PROMPTS
): Promise<PromptResult[]> {
  const results: PromptResult[] = [];

  console.log('💬 Entering chat mode...');
  await page.locator('[data-pw="ask-follow-up-questions"]').click();
  await page.waitForTimeout(1000);
  console.log('✅ Chat mode entered');

  console.log(`\n${'='.repeat(60)}`);
  console.log(`📝 Starting Demo Mode Chat Tests (${prompts.length} prompts)`);
  console.log(`${'='.repeat(60)}\n`);

  for (let i = 0; i < prompts.length; i++) {
    const promptTest = prompts[i];
    console.log(`\n[${i + 1}/${prompts.length}] ${promptTest.description}`);

    const result = await testDemoPrompt(page, promptTest);
    results.push(result);

    // Small delay between prompts
    await page.waitForTimeout(1000);
  }


  console.log('🏠 Exiting chat mode...');
  const backButton = page.locator('[data-pw="ai-chat-header-back-button"]');
  if (await backButton.isVisible()) {
    await backButton.click();
    await page.waitForTimeout(500);
  }
  console.log('✅ Exited chat mode');

  

  return results;
}

/**
 * Print summary of test results
 */
export function printDemoTestSummary(results: PromptResult[]): {
  passedCount: number;
  failedCount: number;
  passRate: number;
} {
  const passedCount = results.filter((r) => r.passed).length;
  const failedCount = results.filter((r) => !r.passed).length;
  const totalTime = results.reduce((sum, r) => sum + r.responseTime, 0);
  const avgTime = Math.round(totalTime / results.length);
  const passRate = (passedCount / results.length) * 100;

  console.log(`\n${'='.repeat(60)}`);
  console.log('📊 DEMO MODE CHAT TEST SUMMARY');
  console.log(`${'='.repeat(60)}`);
  console.log(`✅ Passed: ${passedCount}/${results.length}`);
  console.log(`❌ Failed: ${failedCount}/${results.length}`);
  console.log(`📈 Pass Rate: ${passRate.toFixed(1)}%`);
  console.log(`⏱  Average Response Time: ${avgTime}ms`);
  console.log(`⏱  Total Time: ${Math.round(totalTime / 1000)}s`);

  if (failedCount > 0) {
    console.log(`\n❌ Failed Tests:`);
    results
      .filter((r) => !r.passed)
      .forEach((r, i) => {
        console.log(`   ${i + 1}. "${r.prompt}" - ${r.reason}`);
      });
  }

  console.log(`${'='.repeat(60)}\n`);

  return { passedCount, failedCount, passRate };
}
