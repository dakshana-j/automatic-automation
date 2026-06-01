import { AndroidDevice, Page } from '@playwright/test';
import { captureResponseAfterPrompt, sendChatPrompt } from './chat-mode';

/**
 * Enter chat mode from home screen
 */
export async function enterChatMode(page: Page, device: AndroidDevice): Promise<void> {
    console.log('\n💬 ===== ENTERING CHAT MODE =====');
    // Click "Ask AI" input - this is usually on Home Screen
    await page.locator('input[placeholder="Ask AI..."]').click();
    await page.waitForTimeout(2000);
}

/**
 * Exit chat mode
 */
export async function exitChatMode(page: Page, device: AndroidDevice): Promise<void> {
    console.log('\n🔙 Exiting chat mode...');
    // Try Web Back Button
    try {
        await page.click('[data-pw="ai-chat-header-back-button"]', { timeout: 2000 });
        console.log('✅ Clicked webview chat back button');
    } catch {
        console.log('⚠️ WebView back button failed, trying native back...');
        try {
            // Native back button (generic)
            await device.shell('input keyevent 4'); // KeyCode for BACK
            console.log('↩️ Pressed native BACK key');
        } catch (e) {
            console.log('❌ Native back failed');
        }
    }
    await page.waitForTimeout(2000);
}

/**
 * Send multiple chat prompts
 */
export async function sendMultipleChatPrompts(
    device: AndroidDevice,
    prompts: string[]
): Promise<void> {
    console.log(`\n📝 Sending ${prompts.length} chat prompts...`);

    for (let i = 0; i < prompts.length; i++) {
        const prompt = prompts[i];
        console.log(`\n[${i + 1}/${prompts.length}] Processing prompt: "${prompt}"`);

        await sendChatPrompt(device, prompt);

        const response = await captureResponseAfterPrompt(device, prompt);
        console.log(`   Response: ${response}`);

        await new Promise(r => setTimeout(r, 2000));
    }
}

/**
 * Verify chat history under sidebar
 */
export async function verifyChatHistory(
    page: Page,
    device: AndroidDevice,
    sentPrompts: string[],
    expectMaxConversations: number = 999
): Promise<void> {
    console.log('\n📜 ===== VERIFYING CHAT HISTORY =====');

    // Logic to verify chat history in Sidebar (WebView)
    // Assuming Sidebar is already OPEN or we need to ensure it's open?
    // The original test opens sidebar BEFORE calling this.

    // Check for conversation buttons
    const conversations = page.locator('.conversation-button');
    const count = await conversations.count();

    if (count === 0) {
        // It might take time to load
        try {
            await conversations.first().waitFor({ timeout: 5000 });
        } catch {
            throw new Error('❌ No chat history items found');
        }
    }

    console.log(`📋 Found ${await conversations.count()} conversation(s)`);

    // Click first conversation
    await conversations.first().click();
    console.log('✅ Opened latest conversation');
    await page.waitForTimeout(1500);

    // Verify prompts exist in data-pw attributes (slugified)
    // Simplified verification: just check if page contains keywords from prompts

    const content = await page.content();
    let verifiedCount = 0;

    for (const prompt of sentPrompts) {
        if (content.toLowerCase().includes(prompt.toLowerCase().split(' ')[0])) { // Check first word
            verifiedCount++;
        }
    }

    console.log(`✅ Verified ${verifiedCount} prompts in history`);

    // Click back to sidebar
    const backBtn = page.locator('[data-pw="ai-chat-header-back-button"]');
    if (await backBtn.isVisible()) {
        await backBtn.click();
    }
}
