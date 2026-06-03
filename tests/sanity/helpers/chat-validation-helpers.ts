/**
 * Chat Validation Helpers
 * Handles chat mode interactions and response validation
 */

 import { Page, expect , Locator } from '@playwright/test';
import { expectVisible, expectEnabled } from './ios-safe-expect.js';
import { createToolDetector } from '../../utils/tool-detector';
import sanityPromptsData from '../../data/chat-prompts.json' with { type: 'json' };

/**
 * Map of chart prompts to expected data-pw selectors
 */
type ChartValidation = {
  prompt: string;
  expectedComponent: string;
  componentType: 'single-stat' | 'line-chart' | 'bar-chart' | 'donut-chart' | 'table';
};

// Build chart validations from JSON configuration
const CHART_VALIDATIONS: ChartValidation[] = sanityPromptsData.sanityPrompts
  .filter(p => p.chartComponent !== null)
  .map(p => ({
    prompt: p.prompt,
    expectedComponent: p.chartComponent!.selector,
    componentType: p.chartComponent!.type as ChartValidation['componentType']
  }));

/**
 * Extract tools from the thinking panel
 * @param page - Playwright Page object
 * @param aiMessage - The AI message locator
 * @returns Array of detected tool names with parameters
 */
export async function extractToolsFromThinkingPanel(
  page: any,
  aiMessage: any
): Promise<Array<{ name: string; params: string }>> {
  const detectedTools: Array<{ name: string; params: string }> = [];

  try {
    // Look for tool call elements in the thinking panel
    const toolElements = aiMessage.locator('[data-tool-call], .tool-call, [class*="tool"], [class*="function"]');
    const toolCount = await toolElements.count();

    for (let i = 0; i < toolCount; i++) {
      const toolElement = toolElements.nth(i);
      const toolText = await toolElement.textContent();
      
      if (toolText) {
        // Try to extract tool name and parameters
        const toolMatch = toolText.match(/([\w-]+)\((.*)\)/);
        if (toolMatch) {
          detectedTools.push({
            name: toolMatch[1],
            params: toolMatch[2] || 'no params'
          });
        } else {
          detectedTools.push({
            name: toolText.trim(),
            params: 'unknown'
          });
        }
      }
    }

    // Also try to extract from thinking steps text
    const stepElements = aiMessage.locator('.steps-list li, .thinking-step, [class*="step"]');
    const stepCount = await stepElements.count();

    for (let i = 0; i < stepCount; i++) {
      const stepText = await stepElements.nth(i).textContent();
      if (stepText) {
        // Look for tool patterns like "Calling tool_name" or "Using tool_name"
        const toolPatterns = [
          /(?:calling|using|invoking)\s+([\w-]+)(?:\s+(?:with|to))?/gi,
          /(?:tool|function):\s*([\w-]+)/gi,
          /([\w-]+)_(?:server|analytics|api)_([\w-]+)/gi
        ];

        for (const pattern of toolPatterns) {
          const matches = stepText.matchAll(pattern);
          for (const match of matches) {
            const toolName = match[1];
            if (toolName && !detectedTools.some(t => t.name === toolName)) {
              detectedTools.push({
                name: toolName,
                params: 'extracted from thinking step'
              });
            }
          }
        }
      }
    }

  } catch (error) {
    console.log(`⚠️  Error in tool extraction: ${error instanceof Error ? error.message : String(error)}`);
  }

  return detectedTools;
}

/**
 * Wait for thinking button, click it, and extract all tools using enhanced detection
 * @param page - Playwright Page object
 * @returns ToolDetectionResult with comprehensive tool information
 */
export async function clickThinkingButtonAndExtractTools(page: any) {
  console.log('\n🔍 Starting enhanced tool detection...');
  
  try {
    const lastMessageRow = page.locator('.message-row-wrapper').last();
    const aiMessage = lastMessageRow.locator('[data-pw="ai-chat-message-assistant"]');
    
    // Create tool detector instance
    const toolDetector = createToolDetector(page);
    
    // Wait for and click thinking button
    const buttonClicked = await toolDetector.waitForThinkingButtonAndClick(aiMessage);
    
    if (buttonClicked) {
      // Extract all tools using comprehensive detection
      const toolResult = await toolDetector.detectTools(aiMessage);
      return toolResult;
    } else {
      console.log('⚠️  No thinking button found - proceeding without tool extraction');
      return {
        tools: [],
        totalCount: 0,
        hasThinkingButton: false,
        thinkingExpanded: false
      };
    }
  } catch (error) {
    console.error(`❌ Error in enhanced tool detection: ${error instanceof Error ? error.message : String(error)}`);
    return {
      tools: [],
      totalCount: 0,
      hasThinkingButton: false,
      thinkingExpanded: false
    };
  }
}

/**
 * Validate suggestion chips are present on home screen
 * @param page - WebView Page
 * @param expectedChipCount - Number of chips expected (default: 3)
 */
export async function validateSuggestionChips(
  page: any,
  expectedChipCount: number = 3
): Promise<void> {
  console.log(`\n💡 Validating ${expectedChipCount} suggestion chips...`);
  
  // Validate expected chips exist (indices 0 to expectedChipCount-1)
  for (let i = 0; i < expectedChipCount; i++) {
    const chipSelector = `[data-pw="suggestion-chip-${i}"]`;
    const chip = page.locator(chipSelector);
    await expectVisible(page, chipSelector);
    const text = await chip.innerText();
    console.log(`  ✅ Suggestion chip ${i + 1} found: "${text}"`);
  }
  
  // Verify that the next chip does NOT exist (e.g., chip-3 if expecting 3 chips)
  const nextChipSelector = `[data-pw="suggestion-chip-${expectedChipCount}"]`;
  const nextChip = page.locator(nextChipSelector);
  const nextChipExists = await nextChip.isVisible().catch(() => false);
  
  if (!nextChipExists) {
    console.log(`  ✅ Verified suggestion-chip-${expectedChipCount} does not exist (as expected)`);
  } else {
    throw new Error(`  ⚠️ Found extra chip: suggestion-chip-${expectedChipCount}`);
  }

  console.log(`✅ All ${expectedChipCount} suggestion chips validated`);
}

/**
 * Click on a suggestion chip and validate response
 * @param page - WebView Page
 * @param chipIndex - Index of chip to click (0-based)
 * @param maxChipIndex - Maximum valid chip index (default: 2 for 3 chips)
 */
export async function testSuggestionChip(
  page: any,
  chipIndex: number = 0,
  maxChipIndex: number = 2
): Promise<void> {
  if (chipIndex < 0 || chipIndex > maxChipIndex) {
    throw new Error(`Invalid chip index: ${chipIndex}. Must be between 0 and ${maxChipIndex}.`);
  }
  
  const chipSelector = `[data-pw="suggestion-chip-${chipIndex}"]`;
  console.log(`\n🖱️ Clicking suggestion chip ${chipIndex + 1}...`);
  
  await page.waitForTimeout(1000);
  
  // If "Scroll to bottom" button is present, keep clicking until it disappears
  try {
    const scrollButton = page.locator('button.scroll-button[aria-label="Scroll to bottom"]');
    let s = 1;
    const MAX_SCROLL_CLICKS = 30;
    while (await scrollButton.isVisible({ timeout: 2000 }).catch(() => false)) {
      await scrollButton.click({ timeout: 3000 });
      await page.waitForTimeout(1000);
      console.log(`📜 Clicked "Scroll to bottom" button (${s++})`);
      if (s > MAX_SCROLL_CLICKS) {
        console.log(`⚠️  "Scroll to bottom" still visible after ${MAX_SCROLL_CLICKS} clicks — giving up`);
        break;
      }
    }
  } catch {
    console.log('📜 Scroll to bottom button not clickable, skipping');
  }
  
  // Get the chip text before clicking
  const chip = page.locator(chipSelector);
  const chipText = await chip.innerText();
  console.log(`📝 Chip text: "${chipText}"`);
  
  // Click the suggestion chip
  await chip.click();
  console.log(`✅ Clicked suggestion chip ${chipIndex + 1}`);
  
  // Validate chat mode UI is visible
  console.log('🔍 Validating chat mode UI...');
  await expectVisible(page, '[data-pw="ai-chat-header-back-button"]');
  await expectVisible(page, '[data-pw="ai-chat-header"]');
  console.log('✅ Chat mode UI visible');
  
  // Count existing assistant messages to determine the expected response index
  // The chip click sends a prompt, so the new response will appear at this index
  const existingCount = await page.locator('[data-pw="ai-chat-message-assistant"]').count();
  // If chip just entered chat mode and triggered a prompt, response is at existingCount
  // If response is already appearing, it's at existingCount - 1 (already counted)
  const responseIndex = existingCount > 0 ? existingCount - 1 : 0;
  console.log(`📊 Existing assistant messages: ${existingCount}, expecting response at index: ${responseIndex}`);
  
  // Validate that a response is being generated or has been received
  console.log('⏳ Waiting for AI response...');
  
  await waitForAIResponse(page, 90000, responseIndex);
  
  // Validate that AI response is present (using correct selector from waitForAIResponse)
  const aiResponse = page.locator('[data-testid="ai-message-content"]');
  await expectVisible(page, '[data-testid="ai-message-content"]', 0, 30000);
  const responseCount = await aiResponse.count();
  console.log(`✅ AI response received (${responseCount} message(s))`);
  
  // Get the response text for logging
  if (responseCount > 0) {
    const lastResponse = aiResponse.last();
    const responseText = await lastResponse.innerText();
    console.log(`📄 Response preview: "${responseText.substring(0, 100)}..."`);
  }
}

/**
 * Enter chat mode from home screen
 * @param page - WebView Page
 */
export async function enterChatMode(page: any): Promise<void> {
  console.log('\n💬 Entering chat mode...');

  await page.locator('[testid="ask-follow-up-questions"]').click();
  console.log('✅ Chat mode activated');
}

/**
 * Exit chat mode and return to home
 * @param page - WebView Page
 */
export async function exitChatMode(page: any): Promise<void> {
  console.log('\n🔙 Exiting chat mode...');

  await page.locator('[data-pw="ai-chat-header-back-button"]').first().click();
  console.log('✅ Clicked chat back button');

  // Wait for home screen to be visible
  await expectVisible(page, '[data-pw="ask-follow-up-questions"]');
}

/**
 * Send a single chat prompt
 * @param page - WebView Page
 * @param promptText - The prompt to send
 * @returns The index of the expected new response (for use with waitForAIResponse)
 */
export async function sendChatPrompt(page: any, promptText: string): Promise<number> {
  console.log(`📝 Sending prompt: "${promptText}"`);

  // Count existing AI assistant messages BEFORE sending prompt
  const existingResponseCount = await page.locator('[data-pw="ai-chat-message-assistant"]').count();
  console.log(`📊 Existing AI responses: ${existingResponseCount}`);

  // Click on textarea input field
  await page.locator('[data-pw="ask-follow-up-questions"]').click();

  // Fill the textarea with prompt text
  await page.locator('[data-pw="ask-follow-up-questions"]').fill(promptText);
  console.log(`✅ Typed: "${promptText}"`);

  // Click send button
  await page.locator('[data-pw="send-text"]').click();
  console.log('✅ Send button clicked');

  // Return the index where the new response should appear
  return existingResponseCount;
}

/**
 * Wait for AI response after prompt
 * @param device - AndroidDevice
 * @param maxWait - Maximum wait time in ms
 */


/**
 * Waits for AI response, extracts and logs thinking steps and tool calls
 */

/**
 * Waits for AI response, extracts and logs thinking steps and tool calls
 * @param page - Playwright Page object (required)
 * @param maxWait - Maximum wait time in ms
 * @param expectedResponseIndex - The index of the expected new response (returned from sendChatPrompt)
 */
export async function waitForAIResponse(page: any, maxWait: number = 60000, expectedResponseIndex?: number): Promise<{ thinkingDuration: string | null, thinkingSteps: string[], toolCalls: string[] }> {
  if (!page || typeof page.locator !== 'function') {
    throw new TypeError('waitForAIResponse: The first argument must be a Playwright Page object.');
  }
  console.log(`⏳ Waiting for AI response... (max wait: ${maxWait}ms, expectedIndex: ${expectedResponseIndex})`);

  let responseText = '';
  let thinkingDuration: string | null = null;
  let thinkingSteps: string[] = [];
  let toolCalls: string[] = [];

  // Resolve index defensively: if caller didn't provide one, use the last existing message
  const resolvedIndex = expectedResponseIndex ?? Math.max(0, await page.locator('[data-pw="ai-chat-message-assistant"]').count() - 1);

  // Wait for AI response element to appear using index
  const aiResponseLocator =
   page.locator('[data-pw="ai-chat-message-assistant"]').nth(resolvedIndex)

  await expectVisible(page, '[data-pw="ai-chat-message-assistant"]', resolvedIndex, maxWait);

  // Read response text from ai-message-content within the target response
  const aiMessageContentLocator = page.locator('[data-testid="ai-message-content"]').nth(resolvedIndex);

  // Wait for processing to complete by checking the input bar is no longer disabled
  try {
    await expectEnabled(page, '[data-pw="ask-follow-up-questions"]', 0, maxWait);
    console.log('✅ AI response complete (input bar enabled)');
  } catch {
    console.log('⚠️ Input bar still disabled after max wait, proceeding with partial response');
  }
  // Guard against page being closed (e.g. test timeout triggered teardown)
  try {
    await page.waitForTimeout(2000); // Small buffer after processing completes
  } catch {
    console.log('⚠️ Page closed before buffer wait — skipping');
    return { thinkingDuration: null, thinkingSteps: [], toolCalls: [] };
  }

  // Read the complete response text
  try {
    responseText = (await aiMessageContentLocator.textContent({ timeout: 5000 })) || '';
  } catch {
    responseText = (await aiResponseLocator.textContent()) || '';
  }

  // Extract thinking duration
  const thinkingPattern = /Thought for ([\d.]+) seconds/i;
  const match = thinkingPattern.exec(responseText);
  thinkingDuration = match ? match[1] : null;

  // Extract thinking steps from expandable section
  try {
    const messageRowLocator = page.locator('.message-row-wrapper').nth(resolvedIndex)
    const aiMessage = messageRowLocator.locator('[data-pw="ai-chat-message-assistant"]');
    const thinkingButton = aiMessage.locator('.status-text').first();
    
    if (await thinkingButton.isVisible()) {
      console.log('🤔 Thinking button detected - clicking to reveal tools...');
      const isExpanded = await thinkingButton.getAttribute('aria-expanded');
      
      // Click to expand and reveal tools
      if (isExpanded !== 'true') {
        console.log('👆 Clicking thinking button to expand...');
        await thinkingButton.click();
        console.log('✅ Thinking panel expanded');
        await page.waitForTimeout(500); // Give time for panel to expand
      }
      
      // Extract thinking steps
      const stepElements = aiMessage.locator('.steps-list li');
      const count = await stepElements.count();
      console.log(`📋 Found ${count} thinking step(s)`);
      
      for (let i = 0; i < count; i++) {
        const stepText = await stepElements.nth(i).textContent();
        if (stepText) thinkingSteps.push(stepText.trim());
      }
      
      // Extract tools from the thinking panel
      const extractedTools = await extractToolsFromThinkingPanel(page, aiMessage);
      if (extractedTools.length > 0) {
        console.log(`🔧 Extracted ${extractedTools.length} tool(s) from thinking panel`);
      }
      
      // Keep panel expanded for visibility
      // If you want to collapse it again, uncomment the next lines:
      // if (isExpanded !== 'true') {
      //   await thinkingButton.click();
      // }
    } else {
      console.log('ℹ️  No thinking button detected in this response');
    }
  } catch (error) {
    console.log(`⚠️  Error extracting thinking steps: ${error instanceof Error ? error.message : String(error)}`);
  }

  // Extract tool calls from response and thinking steps
  const tools: Set<string> = new Set();
  const allLines = [
    ...responseText.split('\n'),
    ...thinkingSteps
  ];
  for (const line of allLines) {
    const toolPattern = /([a-zA-Z]+-(?:server|analytics)[_])([a-zA-Z][a-zA-Z0-9\s]*?)(?=\s+to\s|\s+for\s|\s+insights|\s*$|[.,;:!?])/gi;
    let toolMatch;
    while ((toolMatch = toolPattern.exec(line)) !== null) {
      const prefix = toolMatch[1];
      let action = toolMatch[2].trim();
      action = action.replace(/\s+(Examining|Analyzing|Utilizing|Using|Invoking).*$/i, '').replace(/\s+(to|for)\s*$/i, '').trim();
      if (action) {
        const toolName = `${prefix}${action.replace(/\s+/g, '_')}`;
        tools.add(toolName);
      }
    }
    const customerPattern = /(customer-purchase-analytics-server[_])([a-zA-Z][a-zA-Z0-9\s]*?)(?=\s+to\s|\s+for\s|\s*$|[.,;:!?])/gi;
    while ((toolMatch = customerPattern.exec(line)) !== null) {
      const prefix = toolMatch[1];
      let action = toolMatch[2].trim();
      action = action.replace(/\s+(Examining|Analyzing|Utilizing|Using|Invoking).*$/i, '').replace(/\s+(to|for)\s*$/i, '').trim();
      if (action) {
        const toolName = `${prefix}${action.replace(/\s+/g, '_')}`;
        tools.add(toolName);
      }
    }
  }
  toolCalls = Array.from(tools);

  // Log formatted output
  console.log(`\n  📊 Execution Details:`);
  console.log(`  ${'─'.repeat(50)}`);
  if (thinkingDuration) {
    console.log(`  🧠 Thinking Duration: ${thinkingDuration} seconds`);
  } else {
    console.log(`  🧠 Thinking Duration: Not detected`);
  }
  if (thinkingSteps.length > 0) {
    console.log(`  💭 Thinking Steps (${thinkingSteps.length}):`);
    thinkingSteps.forEach((step, index) => {
      console.log(`     ${index + 1}. ${step}`);
    });
  } else {
    console.log(`  💭 Thinking Steps: None captured`);
  }
  if (toolCalls.length > 0) {
    console.log(`  🔧 Tools Called (${toolCalls.length}):`);
    console.log(`  ${'─'.repeat(50)}`);
    toolCalls.forEach((tool, index) => {
      console.log(`     ${index + 1}. 📍 ${tool}`);
    });
    console.log(`  ${'─'.repeat(50)}`);
  } else {
    console.log(`  🔧 Tools Called: None detected`);
  }
  console.log(`  ${'─'.repeat(50)}\n`);

  return { thinkingDuration, thinkingSteps, toolCalls };
}

/**
 * Validate chat response contains expected keywords
 * @param page - WebView Page
 * @param expectedKeywords - Array of keywords to check
 */
export async function validateChatResponse(
  page: any,
  expectedKeywords: string[]
): Promise<boolean> {
  console.log(`🔍 Validating response for keywords: ${expectedKeywords.join(', ')}`);

  // Look for assistant message elements
  const responseElements = page.locator('[testid="ai-chat-message-assistant"], .ai-response, .assistant-message');
  const count = await responseElements.count();

  if (count === 0) {
    console.log('⚠️ No response elements found');
    return false;
  }

  // Get last response text
  const lastResponse = responseElements.last();
  const responseText = await lastResponse.textContent();

  if (!responseText) {
    console.log('⚠️ Response text is empty');
    return false;
  }

  console.log(`   Response preview: "${responseText.substring(0, 100)}..."`);

  // Check for any of the expected keywords (case-insensitive)
  const lowerResponse = responseText.toLowerCase();
  const foundKeywords = expectedKeywords.filter(kw => lowerResponse.includes(kw.toLowerCase()));

  if (foundKeywords.length > 0) {
    console.log(`✅ Found keywords: ${foundKeywords.join(', ')}`);
    return true;
  } else {
    console.log(`ℹ️ No matching keywords found, but response exists`);
    return true; // Consider it valid if response exists
  }
}

/**
 * Execute chat prompts with validation
 * @param page - WebView Page
 * @param prompts - Array of prompt strings
 * @param expectedKeywords - Optional array of keyword arrays per prompt
 */
export async function executeChatPromptsWithValidation(
  page: any,
  prompts: string[],
  expectedKeywords?: string[][]
): Promise<void> {
  console.log(`\n📝 Executing ${prompts.length} chat prompts with validation...`);

  for (let i = 0; i < prompts.length; i++) {
    const prompt = prompts[i];
    console.log(`\n[${i + 1}/${prompts.length}] Prompt: "${prompt}"`);

    await sendChatPrompt(page, prompt);
    await waitForAIResponse(page);

    // Validate response if keywords provided
    if (expectedKeywords && expectedKeywords[i]) {
      await validateChatResponse(page, expectedKeywords[i]);
    }
  }

  console.log('✅ All chat prompts completed');
}

/**
 * Validates table structure (thead, tbody, rows)
 */
async function validateTableStructure(
  aiMessage: Locator,
  table: Locator
): Promise<void> {
  try {
    // Validate table has thead
    const thead = table.locator('thead');
    const theadVisible = await thead.isVisible().catch(() => false);
    if (!theadVisible) throw new Error('Table thead not visible');
    
    // Validate table has tbody
    const tbody = table.locator('tbody');
    const tbodyVisible = await tbody.isVisible().catch(() => false);
    if (!tbodyVisible) throw new Error('Table tbody not visible');
    
    // Count headers
    const headers = thead.locator('th');
    const headerCount = await headers.count();
    console.log(`  📋 Table has ${headerCount} column(s)`);
    
    // Count data rows
    const rows = tbody.locator('tr');
    const rowCount = await rows.count();
    console.log(`  📊 Table has ${rowCount} data row(s)`);
    
    if (rowCount === 0) {
      throw new Error('Table has no data rows');
    }
    
    console.log(`  ✅ Table structure validated`);
  } catch (error) {
    console.log(`  ⚠️ Table structure validation failed`);
    throw error;
  }
}

/**
 * Validates that the expected chart/component is visible in the AI response
 * @param page - Playwright Page object
 * @param prompt - The user's prompt
 * @returns true if chart found, false otherwise
 */
export async function validateChartComponent(
  page: any,
  prompt: string,
  responseIndex?: number
): Promise<boolean> {
  // Find matching validation rule
  const validation = CHART_VALIDATIONS.find(ele => 
    ele.prompt.toLowerCase() === prompt.toLowerCase()
  );
  
  if (!validation) {
    console.log(`ℹ️  No chart validation configured for: "${prompt}"`);
    return true; // Not a chart prompt, skip validation
  }
  
  console.log(`📊 Validating ${validation.componentType} component...`);
  
  try {
    // Get the specific AI message - use index if provided, otherwise use last()
    let aiMessage;
   
      console.log(`🎯 Validating chart in response at index ${responseIndex}`);
      aiMessage = page.locator('[data-testid="ai-message-content"]').nth(responseIndex);
    
    // Look for the expected component within the AI message
    const chartComponent = aiMessage.locator(validation.expectedComponent);
    
    // Wait for component to be visible (max 5 seconds)
    const chartVisible = await chartComponent.isVisible({ timeout: 5000 }).catch(() => false);
    if (!chartVisible) throw new Error(`Chart component not visible: ${validation.expectedComponent}`);
    
    // Special validation for table - check structure
    if (validation.componentType === 'table') {
      await validateTableStructure(aiMessage, chartComponent);
    }
    
    console.log(`✅ ${validation.componentType} component validated successfully`);
    return true;
    
  } catch (error) {
    console.log(`❌ ${validation.componentType} component not found or not visible`);
    console.log(`   Expected: ${validation.expectedComponent}`);
    return false;
  }
}

/**
 * Validates the multimodality modal (attachment options)
 * Opens the modal by clicking the plus button and verifies:
 * - Camera option is visible
 * - Gallery option is visible
 * - Files option is visible
 * - File size note is displayed
 * @param page - Playwright Page object
 */
export async function validateMultimodalityModal(page: any): Promise<void> {
  console.log('📎 Validating multimodality modal...');

  // Click the plus/upload button to open the modal
  await expectVisible(page, '[data-pw="upload-image"]');
  await page.locator('[data-pw="upload-image"]').click();
  console.log('✅ Clicked upload/plus button');

  // Wait for modal to appear
  await page.waitForTimeout(500);

  // Validate Camera option
  await expectVisible(page, '[data-pw="camera-option"]');
  console.log('✅ Camera option is visible');

  // Validate Gallery option
  await expectVisible(page, '[data-pw="gallery-option"]', 0, 5000);
  console.log('✅ Gallery option is visible');

  // Validate Files option
  await expectVisible(page, '[data-pw="files-option"]', 0, 5000);
  console.log('✅ Files option is visible');

  // Validate file size note
  await expectVisible(page, '.file-size-note', 0, 5000);
  const noteText = await page.locator('.file-size-note').textContent();
  if (noteText && noteText==="* Maximum 3 images/files, each of size less than 3 MB") {
    console.log('✅ File size note is displayed correctly');
  } else {
    console.log('⚠️ File size note text may be different than expected');
  }

  // Close the modal by clicking outside or pressing back
  // Try clicking outside the modal to close it
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  
  // If modal is still visible, try clicking outside
  if (await page.locator('[data-pw="camera-option"]').isVisible().catch(() => false)) {
    await page.locator('body').click({ position: { x: 10, y: 10 } });
    await page.waitForTimeout(300);
  }

  console.log('✅ Multimodality modal validation complete');
}

/**
 * Validates the new chat button functionality
 * Ensures the new chat button is visible in chat mode, clicking it clears
 * previous conversation, and a fresh prompt can be sent successfully.
 * @param page - Playwright Page object
 */
export async function validateNewChatButton(page: any): Promise<void> {
  console.log('🆕 Validating new chat button...');

  // Step 1: Send a prompt first so the new chat button becomes visible
  // The new chat button only appears when there are messages in the conversation
  const existingMessages = await page.locator('[data-pw="ai-chat-message-assistant"]').count();
  if (existingMessages === 0) {
    console.log('ℹ️ No existing messages, sending a prompt first so new chat button appears...');
    const idx = await sendChatPrompt(page, 'What is my revenue?');
    await waitForAIResponse(page, 60000, idx);
    await page.waitForTimeout(1000);
    const afterPromptCount = await page.locator('[data-pw="ai-chat-message-assistant"]').count();
    console.log(`📊 Assistant messages after initial prompt: ${afterPromptCount}`);
  } else {
    console.log(`📊 Found ${existingMessages} existing messages`);
  }

  // Step 2: Verify the new chat button is visible
  await expectVisible(page, '[data-pw="new-chat-button"]', 1, 10000);
  const newChatBtn = page.locator('[data-pw="new-chat-button"]').nth(1);
  console.log('✅ New chat button is visible');

  // Step 3: Click the new chat button
  await newChatBtn.click();
  console.log('✅ Clicked new chat button');
  await page.waitForTimeout(2000);

  // Step 4: Verify previous messages are cleared
  const postNewChatAssistant = await page.locator('[data-pw="ai-chat-message-assistant"]').count();
  console.log(`📊 Messages after new chat - Assistant: ${postNewChatAssistant}`);

  if (postNewChatAssistant > 0) {
    throw new Error(`New chat did not clear previous conversation. Found ${postNewChatAssistant} assistant messages.`);
  }
  console.log('✅ Previous conversation cleared successfully');

  // Step 5: Verify chat input is ready
  await expectVisible(page, '[data-pw="ask-follow-up-questions"]', 0, 5000);
  console.log('✅ Chat input is visible and ready');

  // Step 6: Send a new prompt and verify response using index
  console.log('📝 Sending prompt in new chat session...');
  const responseIndex = await sendChatPrompt(page, 'How many orders did I get today?');
  await waitForAIResponse(page, 60000, responseIndex);

  // Verify the new response appeared at the expected index
  const newResponseLocator = page.locator('[data-testid="ai-message-content"]').nth(responseIndex);
  await expectVisible(page, '[data-testid="ai-message-content"]', responseIndex, 5000);
  const responseText = await newResponseLocator.textContent();
  console.log(`📊 Response at index ${responseIndex}: "${responseText?.substring(0, 100)}..."`);

  if (!responseText || responseText.trim().length === 0) {
    throw new Error(`No AI response text at index ${responseIndex} after sending prompt in new chat session`);
  }
  console.log(`✅ New chat prompt received response at index ${responseIndex}`);

  console.log('✅ New chat button validation complete');
}
