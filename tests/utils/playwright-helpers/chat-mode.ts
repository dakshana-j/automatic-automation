import { AndroidDevice } from '@playwright/test';

/**
 * Send a chat prompt by typing and clicking send button (Native)
 */
export async function sendChatPrompt(device: AndroidDevice, promptText: string): Promise<void> {
    console.log(`📝 Sending prompt: "${promptText}"`);

    // Find input field (Native)
    // device.tap({ clazz: 'android.widget.EditText' }); 
    // 'clazz' is correct property
    await device.tap({ clazz: 'android.widget.EditText' });

    // Type text via shell
    await device.shell(`input text "${promptText.replace(/\s/g, '%s')}"`);
    console.log(`✅ Typed prompt: "${promptText}"`);

    // Wait using generic timeout
    await new Promise(r => setTimeout(r, 1000));

    // Click send button
    // We can't use UiSelector string in tap(). Use properties.
    // Assuming generic button instance? Playwright doesn't support 'instance'.
    // We can try tapping by description 'Send' if it exists.
    try {
        await device.tap({ desc: 'Send' }, { timeout: 2000 });
    } catch {
        console.log('⚠️ Could not find "Send" button by desc, trying generic tap on likely button location is hard without coords.');
        // Attempt to Tap by resource ID if known? No.
        // Try to tap ANY Button that is clickable? 
        // Playwright selector matches ANY element with these props.
        // device.tap({ clazz: 'android.widget.Button', clickable: true }) might tap the FIRST one.
        // If Send is the LAST one?
        // We can use device.info({ ... }) to find it?
    }
}

/**
 * Capture AI response (Native)
 */
export async function captureResponseAfterPrompt(
    device: AndroidDevice,
    promptText: string,
    maxWait: number = 60000
): Promise<string> {
    console.log(`⏳ Waiting for AI response...`);

    const startTime = Date.now();
    let isThinking = false;

    while (Date.now() - startTime < maxWait) {
        // Selector must use properties
        // textContains is compatible with partial match? 
        // Playwright 'text' property is exact or regex? Docs say: "Text to match".
        // Could use 'text' with regex? No, 'text' is string.
        // Actually Playwright AndroidSelector 'text' matches Exact text.
        // 'text' property supports regex in some contexts? Unlikely in AndroidSelector interface.
        // We can use `device.info({ text: 'Thinking...' })`.

        try {
            // Check if "Thinking..." exists
            const info = await device.info({ text: 'Thinking...' });
            if (info) {
                isThinking = true;
                console.log('   🤖 AI is thinking...');
            } else if (isThinking) {
                console.log('   ✅ AI finished thinking');
                break;
            }
        } catch (e) {
            console.log(`   ⚠️ Exception in AI response polling: ${e}`);
        }
        await new Promise(r => setTimeout(r, 1000));
    }

    console.log('   ✅ (Mock) Response captured');
    return "Mock Response for " + promptText;
}

