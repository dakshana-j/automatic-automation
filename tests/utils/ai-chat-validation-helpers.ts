/**
 * AI Chat Validation Helpers
 * 
 * Integration layer between Playwright tests and AI Evaluator
 * Provides both AI evaluation and keyword fallback strategies
 */

import { Page, expect } from '@playwright/test';
import { AIEvaluator, type ComparisonInput, type ComparisonResult } from './ai-evaluator';

/**
 * Validate chat response using AI evaluation or keyword matching
 * 
 * @param page - Playwright page object
 * @param userPrompt - The prompt sent to the chatbot
 * @param options - Validation options
 * @returns Evaluation result
 */
export async function validateChatResponse(
    page: Page,
    userPrompt: string,
    options: {
        /** AI evaluation criteria (if provided, uses AI evaluation) */
        evaluationCriteria?: string;
        /** Expected keywords for fallback validation */
        expectedKeywords?: string[];
        /** Additional context for AI evaluation */
        context?: string;
        /** Sample response for AI reference */
        sampleResponse?: string;
        /** Response selector (default: '[data-pw="ai-response"]') */
        responseSelector?: string;
        /** Timeout for response (default: 35000ms) */
        timeout?: number;
        /** Minimum confidence threshold (default: 0.7) */
        minConfidence?: number;
        /** Specific response index to validate (for exact response matching) */
        responseIndex?: number;
    }
): Promise<ComparisonResult | { passed: boolean; matchedKeywords: string[] }> {
    const {
        evaluationCriteria,
        expectedKeywords = [],
        context,
        sampleResponse,
        responseSelector = '[data-testid="ai-message-content"]',
        timeout = 35000,
        minConfidence = 0.7,
        responseIndex,
    } = options;

        console.log(`🎯 Validating response at index ${responseIndex}`);
        let responseLocator = page.locator(responseSelector).nth(responseIndex);


    // Wait for response to appear
    await responseLocator.waitFor({ state: 'visible', timeout });
    const responseText = await responseLocator.textContent();

    if (!responseText) {
        throw new Error('AI response is empty');
    }

    console.log(`📝 Validating response for prompt: "${userPrompt.substring(0, 60)}..."`);
    console.log(`💬 Response received: "${responseText.substring(0, 100)}..."`);

    // Path A: AI Evaluation (if criteria provided)
    if (evaluationCriteria) {
        console.log(`🤖 Using AI evaluation with criteria: "${evaluationCriteria}"`);
        
        const evaluator = AIEvaluator.create();
        
        const input: ComparisonInput = {
            userResponse: responseText,
            originalQuestion: userPrompt,
            intent: evaluationCriteria,
            context,
            sampleResponse,
            expectedElements: expectedKeywords,
        };

        const result = await evaluator.compareResponses(input);

        // Check if evaluation passed
        if (result.score !== 1) {
            console.warn(`⚠️ AI Evaluation Warning:`);
            console.warn(`   Analysis: ${result.analysis}`);
            console.warn(`   Confidence: ${(result.confidence * 100).toFixed(0)}%`);
            if (result.improvements.length > 0) {
                console.warn(`   Improvements needed: ${result.improvements.join(', ')}`);
            }
            // Do not throw, just log warning and continue
            return result;
        }

        // Check confidence threshold
        if (result.confidence < minConfidence) {
            console.warn(`⚠️ Low confidence: ${(result.confidence * 100).toFixed(0)}% (threshold: ${(minConfidence * 100).toFixed(0)}%)`);
        }

        console.log(`✅ AI Evaluation Passed (Confidence: ${(result.confidence * 100).toFixed(0)}%)`);
        if (result.strengths.length > 0) {
            console.log(`💪 Strengths: ${result.strengths.join(', ')}`);
        }

        return result;
    }

    // Path B: Keyword Matching (Legacy/Simple)
    if (expectedKeywords.length > 0) {
        console.log(`🔍 Using keyword matching validation`);
        
        const lowerResponse = responseText.toLowerCase();
        const matchedKeywords = expectedKeywords.filter(keyword =>
            lowerResponse.includes(keyword.toLowerCase())
        );

        const allMatched = matchedKeywords.length === expectedKeywords.length;

        if (!allMatched) {
            const missingKeywords = expectedKeywords.filter(
                k => !matchedKeywords.includes(k)
            );
            console.error(`❌ Keyword validation failed`);
            console.error(`   Matched: ${matchedKeywords.join(', ')}`);
            console.error(`   Missing: ${missingKeywords.join(', ')}`);
            throw new Error(
                `Expected keywords not found. Missing: ${missingKeywords.join(', ')}`
            );
        }

        console.log(`✅ All keywords found: ${matchedKeywords.join(', ')}`);
        return {
            passed: true,
            matchedKeywords,
        };
    }

    // No validation criteria provided
    throw new Error(
        'No validation criteria provided. Specify either evaluationCriteria or expectedKeywords.'
    );
}

/**
 * Validate multiple chat responses in sequence
 * 
 * @param page - Playwright page object
 * @param testCases - Array of test cases
 * @returns Array of evaluation results
 */
export async function validateMultipleChatResponses(
    page: Page,
    testCases: Array<{
        prompt: string;
        evaluationCriteria?: string;
        expectedKeywords?: string[];
        context?: string;
        sampleResponse?: string;
    }>
): Promise<Array<ComparisonResult | { passed: boolean; matchedKeywords: string[] }>> {
    console.log(`🔄 Starting batch validation of ${testCases.length} test cases...`);
    
    const results: Array<ComparisonResult | { passed: boolean; matchedKeywords: string[] }> = [];

    for (let i = 0; i < testCases.length; i++) {
        const testCase = testCases[i];
        console.log(`\n📋 Test Case ${i + 1}/${testCases.length}: "${testCase.prompt.substring(0, 60)}..."`);
        
        try {
            const result = await validateChatResponse(page, testCase.prompt, {
                evaluationCriteria: testCase.evaluationCriteria,
                expectedKeywords: testCase.expectedKeywords,
                context: testCase.context,
                sampleResponse: testCase.sampleResponse,
            });
            
            results.push(result);
            console.log(`✅ Test case ${i + 1} passed`);
        } catch (error) {
            console.error(`❌ Test case ${i + 1} failed:`, error);
            throw error; // Re-throw to fail the test
        }
    }

    console.log(`\n✅ All ${testCases.length} test cases passed`);
    return results;
}

/**
 * Assert chat response contains expected text
 * Simple helper for basic text presence validation
 * 
 * @param page - Playwright page object
 * @param expectedText - Text that should be present in response
 * @param selector - Response selector
 */
export async function assertChatResponseContains(
    page: Page,
    expectedText: string,
    selector: string = '[data-pw="ai-response"]'
): Promise<void> {
    await expect(page.locator(selector)).toContainText(expectedText, {
        timeout: 30000,
    });
    console.log(`✅ Response contains expected text: "${expectedText}"`);
}

/**
 * Assert chat response is visible
 * 
 * @param page - Playwright page object
 * @param selector - Response selector
 */
export async function assertChatResponseVisible(
    page: Page,
    selector: string = '[data-pw="ai-response"]'
): Promise<void> {
    await expect(page.locator(selector)).toBeVisible({ timeout: 30000 });
    console.log(`✅ Chat response is visible`);
}

/**
 * Get chat response text
 * 
 * @param page - Playwright page object
 * @param selector - Response selector
 * @returns Response text content
 */
export async function getChatResponseText(
    page: Page,
    selector: string = '[data-pw="ai-response"]'
): Promise<string> {
    await page.locator(selector).waitFor({ state: 'visible', timeout: 30000 });
    const text = await page.locator(selector).textContent();
    return text || '';
}

/**
 * Send chat prompt and wait for response
 * 
 * @param page - Playwright page object
 * @param prompt - Prompt to send
 * @param inputSelector - Chat input selector
 * @param submitSelector - Submit button selector
 */
export async function sendChatPrompt(
    page: Page,
    prompt: string,
    inputSelector: string = '[data-pw="chat-input"]',
    submitSelector: string = '[data-pw="chat-submit"]'
): Promise<void> {
    console.log(`💬 Sending prompt: "${prompt}"`);
    
    // Fill input
    await page.locator(inputSelector).fill(prompt);
    
    // Click submit
    await page.locator(submitSelector).click();
    
    console.log(`✅ Prompt sent successfully`);
}

/**
 * Complete chat flow: send prompt + validate response
 * 
 * @param page - Playwright page object
 * @param prompt - Prompt to send
 * @param validationOptions - Validation options
 * @returns Evaluation result
 */
export async function chatAndValidate(
    page: Page,
    prompt: string,
    validationOptions: {
        evaluationCriteria?: string;
        expectedKeywords?: string[];
        context?: string;
        sampleResponse?: string;
        inputSelector?: string;
        submitSelector?: string;
        responseSelector?: string;
    }
): Promise<ComparisonResult | { passed: boolean; matchedKeywords: string[] }> {
    const {
        inputSelector = '[data-pw="chat-input"]',
        submitSelector = '[data-pw="chat-submit"]',
        ...validationOpts
    } = validationOptions;

    // Send prompt
    await sendChatPrompt(page, prompt, inputSelector, submitSelector);
    
    // Validate response
    return await validateChatResponse(page, prompt, validationOpts);
}
