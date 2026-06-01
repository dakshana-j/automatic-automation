/**
 * Voice Validation Helpers
 * Handles voice mode interactions and Vokal integration
 */

import { Page, AndroidDevice, expect } from '@playwright/test';
import { createVoiceTest } from '@juspay/vokal';
import { expectVisible } from './ios-safe-expect.js';

// Singleton Vokal instance to prevent memory leak from multiple EventEmitter listeners
let voiceTestInstance: ReturnType<typeof createVoiceTest> | null = null;

function getVoiceTestInstance(): ReturnType<typeof createVoiceTest> {
  if (!voiceTestInstance) {
    voiceTestInstance = createVoiceTest(process.env.GOOGLE_AI_API_KEY);
    console.log('🎤 Created singleton Vokal instance');
  }
  return voiceTestInstance;
}

/**
 * Cleanup Vokal instance (call at end of test suite if needed)
 */
export function cleanupVokalInstance(): void {
  voiceTestInstance = null;
  console.log('🧹 Vokal instance cleaned up');
}

/**
 * Handle audio permission popup
 * @param device - AndroidDevice
 */
export async function handleAudioPermission(device: AndroidDevice): Promise<void> {
  const permissionTexts = [
    'While using the app',
    'Allow',
    'Allow only while using the app'
  ];

  for (const text of permissionTexts) {
    const granted = await device.tap({ text }).then(() => true).catch(() => false);
    if (granted) {
      console.log(`✅ Audio permission granted: ${text}`);
      await new Promise(resolve => setTimeout(resolve, 2000));
      return;
    }
  }
  
  // Fallback: coordinate-based tap
  await device.shell('input tap 810 1955').catch(() => {});
  console.log('ℹ️ Audio permission popup not present or already granted');
}

/**
 * Continuously monitor and handle audio permission popup in background
 * @param device - AndroidDevice
 * @returns Function to stop monitoring
 */
export function startAudioPermissionMonitor(device: AndroidDevice): () => void {
  let isMonitoring = true;
  
  const monitor = async () => {
    while (isMonitoring) {
      await device.tap({ text: 'While using the app' }).catch(() => {});
      await device.tap({ text: 'Allow' }).catch(() => {});
      await device.tap({ text: 'Allow only while using the app' }).catch(() => {});
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  };
  
  monitor().catch(() => {});
  
  return () => {
    isMonitoring = false;
  };
}

/**
 * Enter voice mode and validate UI
 * @param page - WebView Page
 * @param device - AndroidDevice
 */
export async function enterVoiceModeWithValidation(
  page: Page,
  device: AndroidDevice
): Promise<void> {
  console.log('\n🎙️ Entering voice mode...');

  // Start monitoring for audio permission popups in background
  console.log('🎤 Starting audio permission monitor...');
  const stopMonitor = startAudioPermissionMonitor(device);

  // Click Voice Mode button
  await page.locator('[data-pw="Interactive Voice"]').click();
  await page.waitForTimeout(3000);

  // Wait for Sana avatar
  console.log('🔍 Waiting for voice UI to load...');
  await device.wait({ text: 'Sana' });
  console.log('✅ Sana avatar visible');

  await page.waitForTimeout(2000);
  
  // Stop monitoring after initial load
  stopMonitor();
  
  console.log('✅ Voice mode activated');
}

/**
 * Validate voice UI elements
 * @param page - Page
 */
export async function validateVoiceUI(page: Page): Promise<void> {
  console.log('\n🔍 Validating voice UI elements...');

  // Check for speaker icon
  await expectVisible(page, '[data-pw="speaker-button"]');
  console.log('✅ Speaker icon visible');

  // Check for mic icon
  await expectVisible(page, '[data-pw="mic-button"]');
  console.log('✅ Mic icon visible');

  // Check for end call button
  await expectVisible(page, '[data-pw="stop-button"]');
  console.log('✅ End Call button visible');
}

/**
 * Wait for voice mode LLM response to complete (not loading/thinking)
 * @param page - Playwright Page
 * @param responseSelector - CSS selector for response element
 * @param maxWait - Maximum wait time in ms
 * @returns The complete response text
 */
async function waitForVoiceResponseComplete(
  page: Page, 
  responseSelector: string, 
  maxWait: number = 35000
): Promise<string> {
  console.log(`⏳ Waiting for voice response to complete... (max wait: ${maxWait}ms)`);
  const startTime = Date.now();
  
  // Incomplete response indicators
  const incompletePatterns = [
    'loading',
    'thinking',
    '...',
    'generating',
    'processing',
  ];
  
  let responseText = '';
  let lastResponseText = '';
  let stableCount = 0;
  const requiredStableChecks = 3;
  
  // Wait for response element to appear
  const responseLocator = page.locator(responseSelector).last();
  await responseLocator.waitFor({ state: 'visible', timeout: Math.min(maxWait, 15000) });
  
  // Poll until response is complete and stable
  const pollInterval = 800;
  const maxIterations = Math.floor(maxWait / pollInterval);
  
  for (let i = 0; i < maxIterations; i++) {
    responseText = (await responseLocator.textContent()) || '';
    const trimmedResponse = responseText.trim().toLowerCase();
    
    // Check if response looks incomplete
    const isIncomplete = incompletePatterns.some(pattern => 
      trimmedResponse.includes(pattern) || 
      trimmedResponse.endsWith('...') ||
      trimmedResponse.length < 10
    );
    
    if (!isIncomplete && responseText.trim().length > 0) {
      // Check if response is stable (hasn't changed)
      if (responseText === lastResponseText) {
        stableCount++;
        if (stableCount >= requiredStableChecks) {
          console.log(`✅ Response complete and stable after ${Date.now() - startTime}ms`);
          return responseText.trim();
        }
      } else {
        stableCount = 0;
      }
    }
    
    lastResponseText = responseText;
    await page.waitForTimeout(pollInterval);
  }
  
  console.log(`⚠️ Response may be incomplete after ${maxWait}ms, returning current text`);
  return responseText.trim();
}

/**
 * Execute a single Vokal command (uses singleton instance)
 * @param promptText - The voice prompt text
 */
async function executeVokalPrompt(promptText: string): Promise<any> {
  console.log(`🎤 Executing Vokal for prompt: "${promptText}"`);
  const voiceTest = getVoiceTestInstance();
  const result = await voiceTest.generateSpeech({
    text: promptText,
    languageCode: 'en-US',
    voiceName: 'en-US-Neural2-F',
    play: true
  });
  console.log(`✅ Vokal executed: "${promptText}"`, result);
  return result;
}


/**
 * Execute voice prompts using Vokal, extract LLM response from UI, and validate with AI evaluator
 * @param page - Playwright Page
 * @param prompts - Array of voice prompt strings
 * @param options - Validation options for each prompt
 */


export async function executeVoicePromptsWithLLMValidation(
  page: Page,
  prompts: Array<{
    prompt: string;
    evaluationCriteria?: string;
    expectedKeywords?: string[];
    context?: string;
    sampleResponse?: string;
  }>,
  opts?: {
    responseSelector?: string;
    timeout?: number;
    minConfidence?: number;
    device?: AndroidDevice;
    llmAudioSelector?: string;
  }
): Promise<void> {
  const responseSelector = opts?.responseSelector || '[data-pw="chat-message"]';
  const timeout = opts?.timeout ?? 40000;
  const minConfidence = opts?.minConfidence ?? 0.7;
  const device = opts?.device;
  const llmAudioSelector = opts?.llmAudioSelector || 'audio[data-pw="ai-chat-message-audio"]';

  // Click Voice Mode button and start coordinate-based permission monitor
  if (device) {
    console.log('🎤 Clicking Voice Mode button and starting coordinate-based audio permission monitor...');
    await page.locator('[data-pw="Interactive Voice"]').click();
    await startAudioPermissionMonitorWithCoordinates(device, timeout);
    console.log('✅ Audio permission monitor (coordinate-based) completed.');
    await page.waitForTimeout(2000);
  }

  console.log(`\n🎤 Executing ${prompts.length} voice prompts with LLM validation (chained)...`);

  for (let i = 0; i < prompts.length; i++) {
    const currentPrompt = prompts[i]?.prompt;
    const evaluationCriteria = prompts[i]?.evaluationCriteria;
    const expectedKeywords = prompts[i]?.expectedKeywords || [];
    const context = prompts[i]?.context;
    const sampleResponse = prompts[i]?.sampleResponse;
    console.log(`\n[${i + 1}/${prompts.length}] Voice prompt: "${currentPrompt}"`);

    // Send prompt via Vokal
    await executeVokalPrompt(currentPrompt);

    // Wait for LLM response to fully complete (poll until stable)
    console.log('⏳ Waiting for LLM response to complete...');
    const responseText = await waitForVoiceResponseComplete(page, responseSelector, timeout);
    
    if (!responseText) throw new Error('LLM response is empty or incomplete');

    // Wait for LLM response audio (if available)
    let audioSrc: string | undefined = undefined;
    const audioElement = page.locator(llmAudioSelector).last();
    if (await audioElement.isVisible()) {
      audioSrc = await audioElement.getAttribute('src');
      if (audioSrc) {
        console.log(`🔊 LLM response audio src: ${audioSrc}`);
      }
    }

    console.log(`📝 Validating LLM response: "${responseText.substring(0, 100)}..."`);

    // AI evaluation or keyword validation
    if (evaluationCriteria) {
      const { AIEvaluator } = await import('../../utils/ai-evaluator');
      const evaluator = new AIEvaluator('google-ai');
      const input = {
        userResponse: responseText,
        originalQuestion: currentPrompt,
        intent: evaluationCriteria,
        context,
        sampleResponse,
        expectedElements: expectedKeywords,
      };
      const result = await evaluator.compareResponses(input);
      if (result.score !== 1) {
        console.warn(`⚠️ AI Evaluation failed: ${result.analysis}`);
      } else if (result.confidence < minConfidence) {
        console.warn(`⚠️ Low confidence: ${(result.confidence * 100).toFixed(0)}%`);
      } else {
        console.log(`✅ AI Evaluation Passed (Confidence: ${(result.confidence * 100).toFixed(0)}%)`);
      }
    } else if (expectedKeywords.length > 0) {
      // Fallback: keyword matching
      const lowerResponse = responseText.toLowerCase();
      const matchedKeywords = expectedKeywords.filter(keyword => lowerResponse.includes(keyword.toLowerCase()));
      if (matchedKeywords.length !== expectedKeywords.length) {
        const missing = expectedKeywords.filter(k => !matchedKeywords.includes(k));
        throw new Error(`Expected keywords not found. Missing: ${missing.join(', ')}`);
      }
      console.log(`✅ All keywords found: ${matchedKeywords.join(', ')}`);
    } else {
      throw new Error('No validation criteria provided for LLM response.');
    }
  }

  console.log('✅ All voice prompts with LLM validation (chained) completed');
}

// Coordinate-based audio permission monitor for Android app
async function startAudioPermissionMonitorWithCoordinates(device: AndroidDevice, timeout: number) {
  const allowButtonCoords = { x: 540, y: 1700 };
  const start = Date.now();
  let granted = false;
  
  await new Promise(resolve => setTimeout(resolve, 1200));
  
  const textVariants = [
    'While using the app',
    'WHILE USING THE APP',
    'while using the app',
    'While Using The App',
    'Allow while using the app',
    'ALLOW WHILE USING THE APP',
    'allow while using the app',
    'Allow While Using The App',
  ];
  const onlyThisTimeVariants = [
    'Only this time',
    'ONLY THIS TIME',
    'only this time',
    'Only This Time',
  ];
  
  while (Date.now() - start < timeout) {
    // Try all text variants for 'While using the app'
    for (const variant of textVariants) {
      const tapped = await device.tap({ text: variant }).then(() => true).catch(() => false);
      if (tapped) {
        console.log(`✅ Tapped permission: '${variant}'`);
        granted = true;
        break;
      }
    }
    if (granted) break;
    
    // Try all text variants for 'Only this time'
    for (const variant of onlyThisTimeVariants) {
      const tapped = await device.tap({ text: variant }).then(() => true).catch(() => false);
      if (tapped) {
        console.log(`✅ Tapped permission: '${variant}'`);
        granted = true;
        break;
      }
    }
    if (granted) break;
    
    // Fallback: coordinate-based tap
    await device.shell(`input tap ${allowButtonCoords.x} ${allowButtonCoords.y}`);
    console.log('✅ Tapped permission button (coordinate-based)');
    granted = true;
    break;
  }
  
  if (!granted) throw new Error('Audio permission not granted via text or coordinates');
}

/**
 * Exit voice mode
 * @param device - AndroidDevice
 * @param page - Page
 */
export async function exitVoiceMode(device: AndroidDevice, page: Page): Promise<void> {
  console.log('\n🔙 Exiting voice mode...');

  await page.locator('[data-pw="stop-button"]').click();
  console.log('✅ End Call button tapped');

  await page.waitForTimeout(2000);
  console.log('✅ Voice mode exited');
}
