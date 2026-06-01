import { AndroidDevice } from '@playwright/test';
import { wait } from './element-helpers';
import { ANDROID_TIMEOUTS } from '../config/app.config';


/**
 * Wait for an element to appear in UI (using UIAutomator dump)
 * More efficient than hardcoded wait() - returns as soon as element is found
 * @param device - Android device
 * @param searchText - Text to search for in UI dump
 * @param resourceId - Optional resource-id to search for
 * @returns true if element found, false if timeout
 */
export async function waitForElement(
    device: AndroidDevice,
    searchText: string,
    resourceId?: string
): Promise<boolean> {
    const startTime = Date.now();
    const pollInterval = 500;
    const timeout = ANDROID_TIMEOUTS.command;
    
    console.log(`   ⏳ Waiting for "${searchText}"${resourceId ? ` (id: ${resourceId})` : ''}...`);
    
    while (Date.now() - startTime < timeout) {
        try {
            await device.shell('uiautomator dump /sdcard/ui_dump.xml');
            await wait(200);
            const dump = (await device.shell('cat /sdcard/ui_dump.xml')).toString();
            
            if (resourceId) {
                if (dump.includes(`resource-id="${resourceId}"`)) {
                    console.log(`   ✅ Element found (id: ${resourceId}) in ${Date.now() - startTime}ms`);
                    return true;
                }
            } else {
                const escaped = searchText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                const textRegex = new RegExp(`(text|content-desc)="[^"]*${escaped}[^"]*"`, 'i');
                if (textRegex.test(dump)) {
                    console.log(`   ✅ Element "${searchText}" found in ${Date.now() - startTime}ms`);
                    return true;
                }
            }
        } catch (e) {
            // Ignore errors, keep polling
        }
        
        await wait(pollInterval);
    }
    
    console.log(`   ⚠️ Element "${searchText}" not found after ${timeout}ms`);
    return false;
}

/**
 * Check for CAPTCHA/robot verification page
 * Looks for common indicators like "I'm not a robot", "verify", "security check"
 */
export async function  checkForCaptcha(device: AndroidDevice): Promise<boolean> {
    try {
        await device.shell('uiautomator dump /sdcard/ui_dump.xml');
        await wait(300);
        const dump = (await device.shell('cat /sdcard/ui_dump.xml')).toString().toLowerCase();
        
        // Common CAPTCHA indicators
        const captchaIndicators = [
            "i'm not a robot",
            "not a robot",
            "captcha",
            "security check",
            "verify you're human",
            "verify you are human",
            "prove you're human",
            "robot verification",
            "recaptcha"
        ];
        
        for (const indicator of captchaIndicators) {
            if (dump.includes(indicator)) {
                console.log(`   🤖 CAPTCHA indicator found: "${indicator}"`);
                return true;
            }
        }
        
        return false;
    } catch (e) {
        console.log(`   ⚠️ Error checking for CAPTCHA: ${e}`);
        return false;
    }
}

/**
 * Clear text field by triple-tapping at given coordinates to select all, then delete
 */
export async function  clearTextField(device: AndroidDevice, resourceId: string): Promise<boolean> {
    try {
        await device.shell('uiautomator dump /sdcard/ui_dump.xml');
        await wait(300);
        const dump = (await device.shell('cat /sdcard/ui_dump.xml')).toString();
        
        const nodeRegex = new RegExp(`resource-id="${resourceId}"[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"`, 'i');
        const match = dump.match(nodeRegex);
        
        if (match) {
            const tapX = Math.floor((parseInt(match[1]) + parseInt(match[3])) / 2);
            const tapY = Math.floor((parseInt(match[2]) + parseInt(match[4])) / 2);
            
            // Move to end, then triple-tap to select all
            await device.shell('input keyevent KEYCODE_MOVE_END');
            await wait(100);
            await device.shell(`input tap ${tapX} ${tapY} && sleep 0.06 && input tap ${tapX} ${tapY} && sleep 0.06 && input tap ${tapX} ${tapY}`);
            await wait(200);
            await device.shell('input keyevent KEYCODE_DEL');
            await wait(200);
            
            console.log(`   ✅ Cleared field ${resourceId} using triple-tap`);
            return true;
        }
        return false;
    } catch (e) {
        console.log(`   ⚠️ Error clearing field: ${e}`);
        return false;
    }
}

/**
 * Find element by text using UIAutomator dump (works for Chrome Custom Tab)
 *  * @param clickLast - if true, clicks the last matching element (useful for buttons that appear multiple times)
 * @param resourceId - optional resource-id to search for instead of text
 */
export async function clickText(
    device: AndroidDevice, 
    searchText: string, 
    clickLast: boolean = false,
    resourceId?: string
): Promise<boolean> {
    const timeout = ANDROID_TIMEOUTS.command;
    const startTime = Date.now();
    let scrollAttempts = 0;
    const maxScrollAttempts = 5;
    
    const sizeOutput = (await device.shell('wm size')).toString();
    // Prefer override size if present, otherwise use physical size
    const overrideMatch = sizeOutput.match(/Override size:\s*(\d+)x(\d+)/);
    const physicalMatch = sizeOutput.match(/Physical size:\s*(\d+)x(\d+)/);
    const sizeMatch = overrideMatch || physicalMatch;
    if (!sizeMatch) {
        console.log('   ⚠️ Could not get screen size');
        return false;
    }
    const screenWidth = parseInt(sizeMatch[1]);
    const screenHeight = parseInt(sizeMatch[2]);
    const sizeType = overrideMatch ? 'override' : 'physical';
    // Actual visible area is smaller due to status bar, nav bar, and Chrome Custom Tab toolbar
    // Use 91% of screen height as safe clickable area (dynamic for different screen sizes)
    const CLICKABLE_AREA_PERCENTAGE = 0.91;
    const clickableArea = Math.floor(screenHeight * CLICKABLE_AREA_PERCENTAGE);
    
    console.log(`   📱 Screen (${sizeType}): ${screenWidth}x${screenHeight}, clickable: ${Math.floor(CLICKABLE_AREA_PERCENTAGE * 100)}% = y < ${clickableArea}`);
    
    while (Date.now() - startTime < timeout) {
        try {
            await device.shell('uiautomator dump /sdcard/ui_dump.xml');
            await wait(300);
            const dump = (await device.shell('cat /sdcard/ui_dump.xml')).toString();
            
            let foundX = 0, foundY = 0;
            let elementFound = false;
            
            if (resourceId) {
                const nodeRegex = new RegExp(`<node[^>]*resource-id="${resourceId}"[^>]*(?:/>|>)`, 'gi');
                const nodeMatches: string[] = [];
                let nodeMatch: RegExpExecArray | null;
                
                while ((nodeMatch = nodeRegex.exec(dump)) !== null) {
                    nodeMatches.push(nodeMatch[0]);
                }
                
                if (nodeMatches.length > 0) {
                    const targetNode = clickLast ? nodeMatches[nodeMatches.length - 1] : nodeMatches[0];                    
                    const boundsMatch = targetNode.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
                    if (boundsMatch) {
                        foundX = Math.floor((parseInt(boundsMatch[1]) + parseInt(boundsMatch[3])) / 2);
                        foundY = Math.floor((parseInt(boundsMatch[2]) + parseInt(boundsMatch[4])) / 2);
                        elementFound = true;
                        console.log(`   🔍 Found resource-id="${resourceId}" in node with bounds`);
                    }
                }
            } else {
                const escaped = searchText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                                let regex = new RegExp(`content-desc="${escaped}"[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"`, 'gi');
                let matches: RegExpExecArray[] = [];
                let match: RegExpExecArray | null;
                while ((match = regex.exec(dump)) !== null) {
                    matches.push(match);
                }
                
                // Priority 2: Exact text match
                if (matches.length === 0) {
                    regex = new RegExp(`text="${escaped}"[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"`, 'gi');
                    while ((match = regex.exec(dump)) !== null) {
                        matches.push(match);
                    }
                }
                
                // Priority 3: Partial content-desc match
                if (matches.length === 0) {
                    regex = new RegExp(`content-desc="[^"]*${escaped}[^"]*"[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"`, 'gi');
                    while ((match = regex.exec(dump)) !== null) {
                        matches.push(match);
                    }
                }
                
                if (matches.length > 0) {
                    const targetMatch = clickLast ? matches[matches.length - 1] : matches[0];
                    foundX = Math.floor((parseInt(targetMatch[1]) + parseInt(targetMatch[3])) / 2);
                    foundY = Math.floor((parseInt(targetMatch[2]) + parseInt(targetMatch[4])) / 2);
                    elementFound = true;
                }
            }
            
            if (elementFound) {
                console.log(`   📍 Element found at (${foundX}, ${foundY})`);
                
                // Check if element is in clickable viewport
                if (foundY > 0 && foundY < clickableArea) {
                    await device.shell(`input tap ${foundX} ${foundY}`);
                    console.log(`   ✅ Clicked "${searchText}"${resourceId ? ` (id: ${resourceId})` : ''} at (${foundX}, ${foundY})`);
                    return true;
                } else if (foundY >= clickableArea || foundY > screenHeight) {
                    if (scrollAttempts < maxScrollAttempts) {
                        scrollAttempts++;
                        console.log(`   📜 Element at y=${foundY} is below viewport, scrolling down (attempt ${scrollAttempts}/${maxScrollAttempts})...`);
                        
                        const startX = Math.floor(screenWidth / 2);
                        const startY = Math.floor(screenHeight * 0.7);
                        const endY = Math.floor(screenHeight * 0.3);
                        
                        await device.shell(`input swipe ${startX} ${startY} ${startX} ${endY} 300`);
                        await wait(1000);
                        continue; 
                    } else {
                        console.log(`   ⚠️ Max scroll attempts reached, trying to click anyway at (${foundX}, ${foundY})`);
                        await device.shell(`input tap ${foundX} ${foundY}`);
                        return true;
                    }
                } else {
                    console.log(`   📜 Element at y=${foundY} is above viewport, scrolling up...`);
                    const startX = Math.floor(screenWidth / 2);
                    const startY = Math.floor(screenHeight * 0.3);
                    const endY = Math.floor(screenHeight * 0.7);
                    
                    await device.shell(`input swipe ${startX} ${startY} ${startX} ${endY} 300`);
                    await wait(1000);
                    continue;
                }
            }
            
            // Element not found in dump - scroll and retry
            if (scrollAttempts < maxScrollAttempts) {
                scrollAttempts++;
                console.log(`   📜 Element not in UI dump, scrolling down (attempt ${scrollAttempts}/${maxScrollAttempts})...`);
                
                const startX = Math.floor(screenWidth / 2);
                const startY = Math.floor(screenHeight * 0.7);
                const endY = Math.floor(screenHeight * 0.3);
                
                await device.shell(`input swipe ${startX} ${startY} ${startX} ${endY} 300`);
                await wait(1000);
            } else {
                break;
            }
            
        } catch (e) {
            console.log(`   ⚠️ Error: ${e}`);
        }
        await wait(500);
    }
    
    console.log(`   ⚠️ "${searchText}" not found or not clickable`);
    return false;
}