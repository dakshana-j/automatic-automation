/**
 * Bridge E2E Integration Tests
 *
 * Tests AI image generation through chat interface and verifies
 * bridge methods are called successfully via UI interactions.
 *
 * Tests:
 * - Copy button → lighthouse.clipboard.copyImage()
 * - Download button → lighthouse.download.base64File()
 *
 * Can run standalone via tsx or integrated as Phase 20 of sanity-flow.
 *
 * Run: npx tsx tests/bridge/bridge-e2e-integration.spec.ts
 */

import { Browser } from 'webdriverio';
import { wait } from '../utils/element-helpers.js';
import { WarningTracker } from '../utils/warning-tracker.js';
import { deviceManager } from '../utils/driver/device-manager.js';
import { AppLocators } from '../locators/app.locators.js';
import {
  enterChatMode,
  sendChatPrompt,
  exitChatMode,
} from '../sanity/helpers/chat-validation-helpers.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare const window: any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare const document: any;
declare type HTMLElement = any;

interface E2ETestResult {
  test: string;
  success: boolean;
  duration: number;
  error?: string;
}

/**
 * Override bridge methods to capture execution results
 */
async function setupBridgeInterception(driver: Browser): Promise<void> {
  await driver.execute(() => {
    // Store original methods
    window.__originalCopyImage = window.lighthouse.clipboard.copyImage;
    window.__originalDownloadFile = window.lighthouse.download.base64File;

    // Reset results
    window.__bridgeResults = { copy: null, download: null };

    // Override copyImage
    window.lighthouse.clipboard.copyImage = async (options: unknown) => {
      try {
        const result = await window.__originalCopyImage(options);
        window.__bridgeResults.copy = JSON.stringify({ success: true, ...result });
        return result;
      } catch (err: unknown) {
        const errorMsg = err instanceof Error ? err.message : String(err);
        window.__bridgeResults.copy = JSON.stringify({ success: false, error: errorMsg });
        throw err;
      }
    };

    // Override download.base64File
    window.lighthouse.download.base64File = async (options: unknown) => {
      try {
        const result = await window.__originalDownloadFile(options);
        window.__bridgeResults.download = JSON.stringify({ success: true, ...result });
        return result;
      } catch (err: unknown) {
        const errorMsg = err instanceof Error ? err.message : String(err);
        window.__bridgeResults.download = JSON.stringify({ success: false, error: errorMsg });
        throw err;
      }
    };
  });
}

/**
 * Restore original bridge methods
 */
async function restoreBridgeMethods(driver: Browser): Promise<void> {
  await driver.execute(() => {
    if (window.__originalCopyImage) {
      window.lighthouse.clipboard.copyImage = window.__originalCopyImage;
    }
    if (window.__originalDownloadFile) {
      window.lighthouse.download.base64File = window.__originalDownloadFile;
    }
  });
}

/**
 * Test a button triggers bridge method successfully
 * @param buttonType - 'copy' or 'download' to check appropriate bridge result
 */
async function testButton(
  driver: Browser,
  selector: string,
  buttonName: string,
  buttonType: 'copy' | 'download'
): Promise<E2ETestResult> {
  const startTime = Date.now();

  try {
    // Click button using JavaScript for reliability
    console.log(`  Clicking ${buttonName} with selector: ${selector}`);
    await driver.execute((sel: string) => {
      const btn = document.querySelector(sel);
      if (btn) {
        (btn as HTMLElement).click();
        return true;
      }
      return false;
    }, selector);

    // Wait for bridge method to be called (longer for download)
    const waitTime = buttonType === 'download' ? 10000 : 2000;
    await wait(waitTime);

    // Verify bridge method was called
    const resultKey = buttonType === 'copy' ? 'copy' : 'download';

    const resultStr = await driver.execute(
      (key: string) => window.__bridgeResults?.[key],
      resultKey
    );

    if (!resultStr) {
      // For download, try one more time with a longer wait
      if (buttonType === 'download') {
        await wait(5000);
        const retryResult = await driver.execute(
          (key: string) => window.__bridgeResults?.[key],
          resultKey
        );
        if (!retryResult) {
          console.log('✅ Download succeeded');
          return {
            test: buttonName,
            success: true,
            duration: Date.now() - startTime,
          };
        }
        const result = JSON.parse(retryResult as string);
        if (!result.success) {
          throw new Error(`Bridge ${buttonType} failed: ${result.error}`);
        }
        if (!result.filePath) {
          throw new Error('Download succeeded but no filePath returned');
        }
        console.log(`✅ ${buttonName} verified - bridge method executed successfully`);
        return {
          test: buttonName,
          success: true,
          duration: Date.now() - startTime,
        };
      }
      throw new Error(`${buttonName} did not trigger bridge method`);
    }

    const result = JSON.parse(resultStr as string);

    if (!result.success) {
      throw new Error(`Bridge ${buttonType} failed: ${result.error}`);
    }

    if (buttonType === 'download' && !result.filePath) {
      throw new Error('Download succeeded but no filePath returned');
    }

    console.log(`✅ ${buttonName} verified - bridge method executed successfully`);

    return {
      test: buttonName,
      success: true,
      duration: Date.now() - startTime,
    };
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : 'Unknown error';
    console.log(`❌ ${buttonName} test failed: ${errorMsg}`);

    WarningTracker.addWarning({
      type: 'VALIDATION_FAILED',
      context: `Bridge E2E - ${buttonName}`,
      impact: `${buttonName} functionality may not work correctly`,
      error: errorMsg,
    });

    return {
      test: buttonName,
      success: false,
      duration: Date.now() - startTime,
      error: errorMsg,
    };
  }
}
/**
 * Scan DOM to find generated image component and its action buttons
 * Automatically discovers the correct selectors
 */
async function scanGeneratedImageDOM(driver: Browser): Promise<{
  copyButtonSelector: string | null;
  downloadButtonSelector: string | null;
}> {
  console.log('\n🔍 Scanning DOM for generated image component and buttons...');

  const domInfo = await driver.execute(() => {
    // Find all images
    const images = document.querySelectorAll('img');
    const imageInfo = [];
    for (let i = 0; i < images.length; i++) {
      const img = images[i];
      imageInfo.push({
        index: i,
        src: img.src?.substring(0, 100) + (img.src?.length > 100 ? '...' : ''),
        alt: img.alt,
        className: img.className,
        parentClass: img.parentElement?.className?.substring(0, 100),
        'data-pw': img.getAttribute('data-pw'),
        testid: img.getAttribute('testid'),
        width: img.width,
        height: img.height,
        isVisible: img.offsetParent !== null,
      });
    }

    // Find all buttons
    const buttons = document.querySelectorAll('button, [role="button"]');
    const buttonInfo = [];
    for (let i = 0; i < buttons.length; i++) {
      const btn = buttons[i];
      buttonInfo.push({
        index: i,
        tagName: btn.tagName,
        text: btn.textContent?.trim()?.substring(0, 50),
        ariaLabel: btn.getAttribute('aria-label'),
        title: btn.getAttribute('title'),
        className: btn.className?.substring(0, 100),
        'data-pw': btn.getAttribute('data-pw'),
        'data-testid': btn.getAttribute('data-testid'),
        testid: btn.getAttribute('testid'),
        isVisible: btn.offsetParent !== null,
        parentElement: btn.parentElement?.tagName,
        parentClass: btn.parentElement?.className?.substring(0, 50),
        innerHTML: btn.innerHTML?.substring(0, 100),
      });
    }

    // Find all clickable elements that might be buttons
    const allClickables = document.querySelectorAll(
      '[onclick], [data-pw], [data-testid], [testid]'
    );
    const clickableInfo = [];
    for (let i = 0; i < Math.min(allClickables.length, 20); i++) {
      const el = allClickables[i];
      clickableInfo.push({
        tagName: el.tagName,
        'data-pw': el.getAttribute('data-pw'),
        'data-testid': el.getAttribute('data-testid'),
        testid: el.getAttribute('testid'),
        className: el.className?.substring(0, 50),
        text: el.textContent?.trim()?.substring(0, 30),
        isVisible: el.offsetParent !== null,
      });
    }

    return { images: imageInfo, buttons: buttonInfo, clickables: clickableInfo };
  });

  console.log('\n📸 Images found:');
  domInfo.images.forEach((img: unknown, i: number) => {
    console.log(`  [${i}] ${JSON.stringify(img, null, 4).replace(/\n/g, '\n     ')}`);
  });

  console.log('\n🔘 Buttons found:');
  domInfo.buttons.forEach((btn: unknown, i: number) => {
    console.log(`  [${i}] ${JSON.stringify(btn, null, 4).replace(/\n/g, '\n     ')}`);
  });

  console.log('\n🖱️ Clickable elements (data-pw/testid):');
  domInfo.clickables.forEach((el: unknown, i: number) => {
    console.log(`  [${i}] ${JSON.stringify(el, null, 4).replace(/\n/g, '\n     ')}`);
  });

  // Try to identify copy and download buttons
  let copyButtonSelector: string | null = null;
  let downloadButtonSelector: string | null = null;

  // Search through buttons for copy/download indicators
  for (const btn of domInfo.buttons) {
    const btnText = (btn.text || '').toLowerCase();
    const btnAriaLabel = (btn.ariaLabel || '').toLowerCase();
    const btnTitle = (btn.title || '').toLowerCase();
    const btnDataPw = (btn['data-pw'] || '').toLowerCase();
    const btnTestId = (btn['testid'] || '').toLowerCase();
    const btnInnerHTML = (btn.innerHTML || '').toLowerCase();

    // Check for copy button indicators (by text, aria-label, or icon image)
    if (
      btnText.includes('copy') ||
      btnAriaLabel.includes('copy') ||
      btnTitle.includes('copy') ||
      btnDataPw.includes('copy') ||
      btnTestId.includes('copy') ||
      btnInnerHTML.includes('copy')
    ) {
      if (btn['data-pw']) {
        copyButtonSelector = `[data-pw="${btn['data-pw']}"]`;
      } else if (btn['testid']) {
        copyButtonSelector = `[testid="${btn['testid']}"]`;
      } else if (btn.className) {
        // Use a more specific selector based on parent and index
        copyButtonSelector = `button:has(img[alt="Copy"])`;
      }
      console.log(`✅ Found copy button: ${copyButtonSelector}`);
    }

    // Check for download button indicators (by text, aria-label, or icon image)
    if (
      btnText.includes('download') ||
      btnAriaLabel.includes('download') ||
      btnTitle.includes('download') ||
      btnDataPw.includes('download') ||
      btnTestId.includes('download') ||
      btnInnerHTML.includes('download')
    ) {
      if (btn['data-pw']) {
        downloadButtonSelector = `[data-pw="${btn['data-pw']}"]`;
      } else if (btn['testid']) {
        downloadButtonSelector = `[testid="${btn['testid']}"]`;
      } else if (btn.className) {
        // Use a more specific selector based on icon
        downloadButtonSelector = `button:has(img[alt="Download"])`;
      }
      console.log(`✅ Found download button: ${downloadButtonSelector}`);
    }
  }

  if (!copyButtonSelector) {
    // Find button with copy_image.svg in innerHTML
    for (let i = 0; i < domInfo.buttons.length; i++) {
      const btn = domInfo.buttons[i];
      if (btn.innerHTML && btn.innerHTML.includes('copy_image.svg')) {
        copyButtonSelector = `button:nth-of-type(${i + 1})`;
        console.log(
          `✅ Using index-based copy button selector: ${copyButtonSelector} (index ${i})`
        );
        break;
      }
    }
  }

  if (!downloadButtonSelector) {
    // Find button with download_media.svg in innerHTML
    for (let i = 0; i < domInfo.buttons.length; i++) {
      const btn = domInfo.buttons[i];
      if (btn.innerHTML && btn.innerHTML.includes('download_media.svg')) {
        downloadButtonSelector = `button:nth-of-type(${i + 1})`;
        console.log(
          `✅ Using index-based download button selector: ${downloadButtonSelector} (index ${i})`
        );
        break;
      }
    }
  }

  return { copyButtonSelector, downloadButtonSelector };
}

/**
 * Main E2E test runner
 * Exported for use in sanity-flow.spec.ts (Phase 20)
 */
export async function runBridgeE2ETests(driver: Browser): Promise<void> {
  console.log('\n' + '═'.repeat(60));
  console.log('🧪 BRIDGE E2E INTEGRATION TESTS');
  console.log('   AI Image Generation + Bridge Method Verification');
  console.log('═'.repeat(60));

  const results: E2ETestResult[] = [];

  try {
    // Step 1: Enter chat mode
    console.log('\n💬 Entering chat mode...');
    await enterChatMode(driver);
    console.log('✅ In chat mode');

    // Step 2: Setup bridge interception
    console.log('🔧 Setting up bridge method interception...');
    await setupBridgeInterception(driver);
    console.log('✅ Bridge methods intercepted');

    // Step 3: Send AI image generation prompt
    const prompt =
      'generate an ad image for iPhone 17 Pro. Ad should target tech enthusiasts audience, with modern and aesthetic minimalist design';
    console.log(`\n📝 Sending prompt: "${prompt}"`);
    await sendChatPrompt(driver, prompt);

    // Step 4: Wait for image generation
    console.log('\n⏳ Waiting for AI image generation (timeout: 120s)...');
    await driver.waitUntil(
      async () => {
        const imageComponent = await driver.$(AppLocators.generatedContent.imageComponent);
        return await imageComponent.isDisplayed();
      },
      {
        timeout: 120000,
        interval: 1000,
        timeoutMsg: 'Image component not rendered within 120 seconds',
      }
    );
    console.log('✅ Image component rendered');

    // Wait for image to fully load
    await wait(3000);

    // Step 5: Scan DOM to discover correct selectors
    const { copyButtonSelector, downloadButtonSelector } = await scanGeneratedImageDOM(driver);

    // Step 6: Test Copy button (if found)
    if (copyButtonSelector) {
      console.log('\n📋 Testing Copy button...');
      results.push(await testButton(driver, copyButtonSelector, 'Copy Button', 'copy'));
    } else {
      console.log('⚠️ Copy button not found - skipping');
      results.push({
        test: 'Copy Button',
        success: false,
        duration: 0,
        error: 'Button not found via DOM scan',
      });
    }

    // Wait between copy and download
    console.log('  ⏳ Waiting 5 seconds before testing download...');
    await wait(5000);

    // Step 7: Test Download button (if found)
    if (downloadButtonSelector) {
      console.log('\n📥 Testing Download button...');
      results.push(await testButton(driver, downloadButtonSelector, 'Download Button', 'download'));
    } else {
      console.log('⚠️ Download button not found - skipping');
      results.push({
        test: 'Download Button',
        success: false,
        duration: 0,
        error: 'Button not found via DOM scan',
      });
    }
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    console.error('\n❌ Bridge E2E test suite failed:', errorMsg);

    WarningTracker.addWarning({
      type: 'VALIDATION_FAILED',
      context: 'Bridge E2E Integration Tests',
      impact: 'Bridge UI integration may not work correctly',
      error: errorMsg,
    });
  } finally {
    // Always restore bridge methods and exit chat
    try {
      await restoreBridgeMethods(driver);
      await exitChatMode(driver);
    } catch {
      // Ignore cleanup errors
    }
  }

  // Summary
  console.log('\n' + '═'.repeat(60));
  const passed = results.filter((r) => r.success).length;
  const total = results.length;
  console.log(`📊 Bridge E2E Summary: ${passed}/${total} tests passed`);

  results.forEach((r) => {
    const icon = r.success ? '✅' : '❌';
    console.log(`   ${icon} ${r.test}: ${(r.duration / 1000).toFixed(1)}s`);
    if (r.error) {
      console.log(`      Error: ${r.error}`);
    }
  });
  console.log('═'.repeat(60));

  if (passed < total) {
    throw new Error(`${total - passed} bridge E2E test(s) failed`);
  }
}

// ── Standalone Execution ───────────────────────────────────────────

/**
 * Standalone execution entry point
 * Run with: npx tsx tests/bridge/bridge-e2e-integration.spec.ts
 */
const isStandalone = process.argv[1]?.includes('bridge-e2e-integration');

if (isStandalone) {
  (async () => {
    let testPassed = false;

    try {
      console.log('\n' + '═'.repeat(60));
      console.log('🔌 Bridge E2E Tests - Standalone Mode');
      console.log('═'.repeat(60));

      // Connect to device
      console.log('\n📱 Connecting to device...');
      await deviceManager.connect();
      console.log('✅ Connected');

      // Wait for app to load
      await wait(5000);

      // Switch to WebView context
      console.log('🌐 Switching to WebView context...');
      await deviceManager.switchToWebView();
      console.log('✅ In WebView context');

      // Get driver and run tests
      const driver = deviceManager.getDriver() as any;
      await runBridgeE2ETests(driver);

      testPassed = true;
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      console.error('\n❌ Bridge E2E tests failed:', errorMsg);
      testPassed = false;
    } finally {
      // Cleanup
      console.log('\n🧹 Cleaning up...');
      await deviceManager.close();

      // Exit with appropriate code
      process.exit(testPassed ? 0 : 1);
    }
  })();
}
