/**
 * Tool Detection Utility
 * Extracts and analyzes tools being called by AI responses
 */

import { Page, Locator } from '@playwright/test';

export type DetectedTool = {
  name: string;
  params: Record<string, any>;
  timestamp: number;
  source: 'thinking-panel' | 'response-text' | 'step-text';
};

export type ToolDetectionResult = {
  tools: DetectedTool[];
  totalCount: number;
  hasThinkingButton: boolean;
  thinkingExpanded: boolean;
};

/**
 * Main tool detector class
 */
export class ToolDetector {
  public page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  /**
   * Detect and extract all tools from the AI response
   */
  async detectTools(aiMessageLocator: Locator): Promise<ToolDetectionResult> {
    const result: ToolDetectionResult = {
      tools: [],
      totalCount: 0,
      hasThinkingButton: false,
      thinkingExpanded: false
    };

    try {
      // Check if thinking button exists
      const thinkingButton = aiMessageLocator.locator('.status-text').first();
      result.hasThinkingButton = await thinkingButton.isVisible().catch(() => false);

      if (result.hasThinkingButton) {
        console.log('🤔 Thinking button detected - extracting tools...');
        
        // Click to expand if not already expanded
        const isExpanded = await thinkingButton.getAttribute('aria-expanded');
        result.thinkingExpanded = isExpanded === 'true';

        if (!result.thinkingExpanded) {
          await thinkingButton.click();
          await this.page.waitForTimeout(500);
          result.thinkingExpanded = true;
          console.log('✅ Thinking panel expanded');
        }

        // Extract tools from thinking panel
        const panelTools = await this.extractToolsFromPanel(aiMessageLocator);
        result.tools.push(...panelTools);
      }

      // Extract tools from response text
      const responseText = await aiMessageLocator.textContent();
      if (responseText) {
        const textTools = this.extractToolsFromText(responseText, 'response-text');
        result.tools.push(...textTools);
      }

      // Deduplicate tools by name
      result.tools = this.deduplicateTools(result.tools);
      result.totalCount = result.tools.length;

      // Log results
      this.logDetectedTools(result);

    } catch (error) {
      console.error(`❌ Error detecting tools: ${error instanceof Error ? error.message : String(error)}`);
    }

    return result;
  }

  /**
   * Extract tools from the thinking panel
   */
  private async extractToolsFromPanel(aiMessageLocator: Locator): Promise<DetectedTool[]> {
    const tools: DetectedTool[] = [];

    try {
      // Look for various tool-related elements
      const selectors = [
        '[data-tool-call]',
        '.tool-call',
        '[class*="tool"]',
        '[class*="function-call"]',
        '.steps-list li',
        '.thinking-step'
      ];

      for (const selector of selectors) {
        const elements = aiMessageLocator.locator(selector);
        const count = await elements.count();

        for (let i = 0; i < count; i++) {
          const element = elements.nth(i);
          const text = await element.textContent();
          
          if (text) {
            const extractedTools = this.extractToolsFromText(text, 'thinking-panel');
            tools.push(...extractedTools);
          }
        }
      }

    } catch (error) {
      console.log(`⚠️ Error extracting from panel: ${error instanceof Error ? error.message : String(error)}`);
    }

    return tools;
  }

  /**
   * Extract tools from text using pattern matching
   */
  private extractToolsFromText(text: string, source: DetectedTool['source']): DetectedTool[] {
    const tools: DetectedTool[] = [];
    const timestamp = Date.now();

    // Pattern 1: Standard tool format - tool_name(params)
    const pattern1 = /(\w+(?:_\w+)*)\s*\(([^)]*)\)/g;
    let match;

    while ((match = pattern1.exec(text)) !== null) {
      const name = match[1];
      const paramsStr = match[2];
      
      // Skip common false positives
      if (this.isValidToolName(name)) {
        tools.push({
          name,
          params: this.parseParams(paramsStr),
          timestamp,
          source
        });
      }
    }

    // Pattern 2: Server/Analytics tools - prefix_server_action format
    const pattern2 = /(\w+(?:-\w+)*)-(?:server|analytics)_(\w+(?:_\w+)*)/gi;
    while ((match = pattern2.exec(text)) !== null) {
      const prefix = match[1];
      const action = match[2];
      const name = `${prefix}-server_${action}`;
      
      tools.push({
        name,
        params: {},
        timestamp,
        source
      });
    }

    // Pattern 3: Natural language tool mentions
    const pattern3 = /(?:calling|using|invoking|executing)\s+(?:the\s+)?([a-zA-Z][a-zA-Z0-9_-]+)(?:\s+tool|\s+function)?/gi;
    while ((match = pattern3.exec(text)) !== null) {
      const name = match[1];
      
      if (this.isValidToolName(name)) {
        tools.push({
          name,
          params: {},
          timestamp,
          source
        });
      }
    }

    // Pattern 4: Tool mentions with "tool:" or "function:" prefix
    const pattern4 = /(?:tool|function):\s*([a-zA-Z][a-zA-Z0-9_-]+)/gi;
    while ((match = pattern4.exec(text)) !== null) {
      tools.push({
        name: match[1],
        params: {},
        timestamp,
        source
      });
    }

    return tools;
  }

  /**
   * Validate if a string is a valid tool name
   */
  private isValidToolName(name: string): boolean {
    // Exclude common false positives
    const excludeList = [
      'thought', 'thinking', 'response', 'answer', 'question',
      'user', 'assistant', 'system', 'error', 'warning',
      'console', 'log', 'debug', 'info', 'trace'
    ];

    const lowerName = name.toLowerCase();
    
    // Must have reasonable length
    if (name.length < 3 || name.length > 50) return false;
    
    // Shouldn't be in exclude list
    if (excludeList.includes(lowerName)) return false;
    
    // Should contain underscores or hyphens (typical tool naming)
    if (!name.includes('_') && !name.includes('-')) {
      // Exception: if it's all lowercase and short, likely not a tool
      if (name === lowerName && name.length < 8) return false;
    }
    
    return true;
  }

  /**
   * Parse parameter string into object
   */
  private parseParams(paramsStr: string): Record<string, any> {
    const params: Record<string, any> = {};
    
    if (!paramsStr || paramsStr.trim() === '') {
      return params;
    }

    try {
      // Try JSON parsing first
      const jsonMatch = paramsStr.match(/\{.*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }

      // Parse key=value pairs
      const pairs = paramsStr.split(',');
      for (const pair of pairs) {
        const [key, ...valueParts] = pair.split('=');
        if (key && valueParts.length > 0) {
          const value = valueParts.join('=').trim();
          params[key.trim()] = value.replace(/['"]/g, '');
        }
      }
    } catch (error) {
      // If parsing fails, store as raw string
      params.raw = paramsStr;
    }

    return params;
  }

  /**
   * Deduplicate tools by name (keep first occurrence)
   */
  private deduplicateTools(tools: DetectedTool[]): DetectedTool[] {
    const seen = new Set<string>();
    const unique: DetectedTool[] = [];

    for (const tool of tools) {
      if (!seen.has(tool.name)) {
        seen.add(tool.name);
        unique.push(tool);
      }
    }

    return unique;
  }

  /**
   * Log detected tools in a formatted way
   */
  private logDetectedTools(result: ToolDetectionResult): void {
    console.log('\n╔═══════════════════════════════════════════════════════════╗');
    console.log('║              🔧 TOOL DETECTION REPORT                     ║');
    console.log('╚═══════════════════════════════════════════════════════════╝');
    
    console.log(`\n📊 Summary:`);
    console.log(`   Total Tools Detected: ${result.totalCount}`);
    console.log(`   Thinking Button Present: ${result.hasThinkingButton ? '✅ Yes' : '❌ No'}`);
    console.log(`   Thinking Panel Expanded: ${result.thinkingExpanded ? '✅ Yes' : '❌ No'}`);

    if (result.tools.length > 0) {
      console.log(`\n🔧 Detected Tools:`);
      console.log('   ' + '─'.repeat(55));
      
      result.tools.forEach((tool, index) => {
        console.log(`   ${index + 1}. 📍 ${tool.name}`);
        console.log(`      Source: ${tool.source}`);
        
        if (Object.keys(tool.params).length > 0) {
          console.log(`      Params: ${JSON.stringify(tool.params, null, 2).split('\n').join('\n      ')}`);
        } else {
          console.log(`      Params: (none)`);
        }
        
        if (index < result.tools.length - 1) {
          console.log('      ' + '·'.repeat(50));
        }
      });
      
      console.log('   ' + '─'.repeat(55));
    } else {
      console.log(`\n⚠️  No tools detected in this response`);
    }
    
    console.log('\n' + '═'.repeat(63) + '\n');
  }

  /**
   * Wait for thinking button to appear and click it
   */
  async waitForThinkingButtonAndClick(aiMessageLocator: Locator, timeout: number = 5000): Promise<boolean> {
    try {
      const thinkingButton = aiMessageLocator.locator('.status-text').first();
      
      // Wait for button to be visible
      await thinkingButton.waitFor({ state: 'visible', timeout });
      
      console.log('🤔 Thinking button appeared - clicking...');
      
      // Check if already expanded
      const isExpanded = await thinkingButton.getAttribute('aria-expanded');
      
      if (isExpanded !== 'true') {
        await thinkingButton.click();
        await this.page.waitForTimeout(500);
        console.log('✅ Thinking panel expanded successfully');
        return true;
      } else {
        console.log('ℹ️  Thinking panel was already expanded');
        return true;
      }
      
    } catch (error) {
      console.log(`⚠️  Thinking button not found or not clickable: ${error instanceof Error ? error.message : String(error)}`);
      return false;
    }
  }
}

/**
 * Helper function to create a ToolDetector instance
 */
export function createToolDetector(page: Page): ToolDetector {
  return new ToolDetector(page);
}

/**
 * Quick function to detect tools from the last AI message
 */
export async function detectToolsFromLastMessage(page: Page): Promise<ToolDetectionResult> {
  const detector = new ToolDetector(page);
  const lastMessage = page.locator('[data-pw="ai-chat-message-assistant"]').last();
  return await detector.detectTools(lastMessage);
}
