/**
 * Bridge Functionality Tests - Base64 Download & Clipboard
 *
 * Tests window.lighthouse.download.base64File() and
 * window.lighthouse.clipboard.copyImage() bridge methods.
 *
 * Can run standalone via tsx or integrated as Phase 19 of sanity-flow.
 *
 * Run: npx tsx tests/bridge/bridge-functionality.spec.ts
 *
 * Reports:
 * - Console output with pass/fail per test
 * - Integrates with WarningTracker for non-fatal issues
 * - Throws on failure for CI integration
 */

import { Browser } from 'webdriverio';
import { wait } from '../utils/element-helpers.js';
import { WarningTracker } from '../utils/warning-tracker.js';
import { deviceManager } from '../utils/driver/device-manager.js';
import {
  SAMPLE_PNG_BASE64,
  SAMPLE_PDF_BASE64,
  SAMPLE_PNG_WITH_DATA_URI,
  SAMPLE_WEBP_BASE64,
  INVALID_BASE64,
  TEST_FILE_NAMES,
  WHITESPACE_ONLY,
  getTestFileNames,
  BridgeResponse,
  DownloadOptions,
  ClipboardOptions,
  TestCounters,
} from './helpers/bridge-test-data.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare const window: any;

// ── Bridge Method Callers ───────────────────────────────────────────

/**
 * Call window.lighthouse.download.base64File() via WebView bridge
 * Uses driver.execute() with 1-second delay for async operations
 */
async function callBridgeDownload(
  driver: Browser,
  options: DownloadOptions
): Promise<BridgeResponse> {
  await driver.execute((opts) => {
    window.__bridgeResult = null;
    try {
      window.lighthouse.download
        .base64File(opts)
        .then((res) => {
          window.__bridgeResult = JSON.stringify(res);
        })
        .catch((err) => {
          window.__bridgeResult = JSON.stringify({
            success: false,
            error: err.message,
            jsError: true,
          });
        });
    } catch (syncErr: any) {
      window.__bridgeResult = JSON.stringify({
        success: false,
        error: syncErr.message,
        jsError: true,
      });
    }
  }, options);

  await wait(1000);

  const resultStr = await driver.execute(() => window.__bridgeResult);
  if (!resultStr) {
    throw new Error('Bridge operation timed out (no result after 1 second)');
  }
  return JSON.parse(resultStr as string) as BridgeResponse;
}

/**
 * Call window.lighthouse.clipboard.copyImage() via WebView bridge
 * Uses driver.execute() with 1-second delay for async operations
 */
async function callBridgeClipboard(
  driver: Browser,
  options: ClipboardOptions
): Promise<BridgeResponse> {
  await driver.execute((opts) => {
    window.__bridgeResult = null;
    try {
      window.lighthouse.clipboard
        .copyImage(opts)
        .then((res) => {
          window.__bridgeResult = JSON.stringify(res);
        })
        .catch((err) => {
          window.__bridgeResult = JSON.stringify({
            success: false,
            error: err.message,
            jsError: true,
          });
        });
    } catch (syncErr: any) {
      window.__bridgeResult = JSON.stringify({
        success: false,
        error: syncErr.message,
        jsError: true,
      });
    }
  }, options);

  await wait(1000);

  const resultStr = await driver.execute(() => window.__bridgeResult);
  if (!resultStr) {
    throw new Error('Bridge operation timed out (no result after 1 second)');
  }
  return JSON.parse(resultStr as string) as BridgeResponse;
}

// ── Test Runner Utilities ─────────────────────────────────────────

/**
 * Run a single test with proper error handling
 * Logs success/failure and returns updated counters
 */
async function runTest(
  name: string,
  testFn: () => Promise<void>,
  counters: TestCounters
): Promise<TestCounters> {
  try {
    await testFn();
    console.log(`  ✅ ${name}`);
    return { passed: counters.passed + 1, failed: counters.failed };
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : 'Unknown error';
    console.log(`  ❌ ${name}`);
    console.log(`     Error: ${errorMsg}`);

    WarningTracker.addWarning({
      type: 'VALIDATION_FAILED',
      context: `Bridge test failed: ${name}`,
      impact: 'Bridge functionality may not work correctly',
      error: errorMsg,
    });

    return { passed: counters.passed, failed: counters.failed + 1 };
  }
}

// ── Test Cases ──────────────────────────────────────────────────────

/**
 * Test 1: Download valid PNG file
 * Expected: success=true with filePath
 */
async function testDownloadValidPng(driver: Browser): Promise<void> {
  const fileNames = getTestFileNames();
  const result = await callBridgeDownload(driver, {
    base64Data: SAMPLE_PNG_BASE64,
    fileName: fileNames.png,
    mimeType: 'image/png',
    showNotification: true,
  });

  if (!result.success) {
    throw new Error(`Expected success but got error: ${result.error}`);
  }
  if (!result.filePath || !result.filePath.includes(fileNames.png)) {
    throw new Error(`Expected filePath to contain ${fileNames.png}, got: ${result.filePath}`);
  }
}

/**
 * Test 2: Download valid PDF file
 * Expected: success=true with filePath
 */
async function testDownloadValidPdf(driver: Browser): Promise<void> {
  const fileNames = getTestFileNames();
  const result = await callBridgeDownload(driver, {
    base64Data: SAMPLE_PDF_BASE64,
    fileName: fileNames.pdf,
    mimeType: 'application/pdf',
    showNotification: false,
  });

  if (!result.success) {
    throw new Error(`Expected success but got error: ${result.error}`);
  }
  if (!result.filePath || !result.filePath.includes(fileNames.pdf)) {
    throw new Error(`Expected filePath to contain ${fileNames.pdf}, got: ${result.filePath}`);
  }
}

/**
 * Test 3: Download with data URI prefix (auto-strip)
 * Expected: Bridge strips prefix and succeeds
 */
async function testDownloadWithDataUriPrefix(driver: Browser): Promise<void> {
  const fileNames = getTestFileNames();
  const result = await callBridgeDownload(driver, {
    base64Data: SAMPLE_PNG_WITH_DATA_URI,
    fileName: fileNames.png,
    showNotification: false,
  });

  if (!result.success) {
    throw new Error(`Expected data URI to be auto-stripped, got error: ${result.error}`);
  }
}

/**
 * Test 4: Filename collision handling
 * Download same file twice, verify second has (1) suffix
 */
async function testFilenameCollision(driver: Browser): Promise<void> {
  const baseName = `bridge-collision-${Date.now()}`;
  const fileName1 = `${baseName}.png`;
  const fileName2 = `${baseName}(1).png`;

  // First download
  const result1 = await callBridgeDownload(driver, {
    base64Data: SAMPLE_PNG_BASE64,
    fileName: fileName1,
    showNotification: true,
  });

  if (!result1.success) {
    throw new Error(`First download failed: ${result1.error}`);
  }

  // Second download (should create collision and auto-increment)
  const result2 = await callBridgeDownload(driver, {
    base64Data: SAMPLE_PNG_BASE64,
    fileName: fileName1,
    showNotification: true,
  });

  if (!result2.success) {
    throw new Error(`Second download failed: ${result2.error}`);
  }

  if (!result2.filePath?.includes('(1)')) {
    throw new Error(
      `Expected filename collision handling with (1) suffix, got: ${result2.filePath}`
    );
  }
}

/**
 * Test 5: Empty filename (JS validation rejection)
 * Expected: JS-side Promise rejection
 */
async function testDownloadEmptyFilename(driver: Browser): Promise<void> {
  const result = await callBridgeDownload(driver, {
    base64Data: SAMPLE_PNG_BASE64,
    fileName: '',
    showNotification: false,
  });

  // Empty string is falsy, so JS should reject
  if (result.success || !result.jsError) {
    throw new Error(
      `Expected JS-side rejection for empty filename, got: ${JSON.stringify(result)}`
    );
  }
  if (!result.error?.includes('fileName') && !result.error?.includes('required')) {
    throw new Error(`Expected 'fileName is required' error, got: ${result.error}`);
  }
}

/**
 * Test 6: Invalid base64 data (Native error)
 * Expected: Native returns { success: false, error: "Invalid base64 data" }
 */
async function testDownloadInvalidBase64(driver: Browser): Promise<void> {
  const fileNames = getTestFileNames();
  const result = await callBridgeDownload(driver, {
    base64Data: INVALID_BASE64,
    fileName: fileNames.png,
    showNotification: true,
  });

  if (result.success) {
    throw new Error('Expected failure for invalid base64');
  }
  if (!result.error?.toLowerCase().includes('invalid')) {
    throw new Error(`Expected "Invalid base64 data" error, got: ${result.error}`);
  }
}

/**
 * Test 7: Missing base64Data parameter (JS validation)
 * Expected: JS-side Promise rejection before native call
 */
async function testDownloadMissingBase64Data(driver: Browser): Promise<void> {
  const fileNames = getTestFileNames();
  const result = await callBridgeDownload(driver, {
    base64Data: undefined as unknown as string,
    fileName: fileNames.png,
    showNotification: false,
  });

  if (result.success || !result.jsError) {
    throw new Error(`Expected JS-side rejection, got: ${JSON.stringify(result)}`);
  }
  if (!result.error?.includes('base64Data')) {
    throw new Error(`Expected 'base64Data is required' error, got: ${result.error}`);
  }
}

// ── Clipboard Tests ────────────────────────────────────────────────

/**
 * Test 8: Copy valid PNG to clipboard
 * Expected: success=true
 */
async function testClipboardValidPng(driver: Browser): Promise<void> {
  const result = await callBridgeClipboard(driver, {
    base64Data: SAMPLE_PNG_BASE64,
    mimeType: 'image/png',
  });

  if (!result.success) {
    throw new Error(`Expected success but got error: ${result.error}`);
  }
}

/**
 * Test 9: Copy with data URI prefix (auto-strip)
 * Expected: Bridge strips prefix and succeeds
 */
async function testClipboardWithDataUriPrefix(driver: Browser): Promise<void> {
  const result = await callBridgeClipboard(driver, {
    base64Data: SAMPLE_PNG_WITH_DATA_URI,
    mimeType: 'image/png',
  });

  if (!result.success) {
    throw new Error(`Expected data URI to be auto-stripped, got error: ${result.error}`);
  }
}

/**
 * Test 10: WebP format rejection (Native error)
 * Expected: Native detects WebP and returns error
 */
async function testClipboardWebpRejection(driver: Browser): Promise<void> {
  const result = await callBridgeClipboard(driver, {
    base64Data: SAMPLE_WEBP_BASE64,
    mimeType: 'image/webp',
  });

  if (result.success) {
    throw new Error('Expected WebP format to be rejected');
  }
  if (!result.error?.toLowerCase().includes('webp')) {
    throw new Error(`Expected WebP error message, got: ${result.error}`);
  }
}

/**
 * Test 11: Missing base64Data parameter (JS validation)
 * Expected: JS-side Promise rejection
 */
async function testClipboardMissingBase64Data(driver: Browser): Promise<void> {
  const result = await callBridgeClipboard(driver, {
    base64Data: undefined as unknown as string,
    mimeType: 'image/png',
  });

  if (result.success || !result.jsError) {
    throw new Error(`Expected JS-side rejection, got: ${JSON.stringify(result)}`);
  }
  if (!result.error?.includes('base64Data')) {
    throw new Error(`Expected 'base64Data is required' error, got: ${result.error}`);
  }
}

// ── Main Test Runner ──────────────────────────────────────────────

/**
 * Run all bridge functionality tests
 * Exported for use in sanity-flow.spec.ts (Phase 19)
 * Also used for standalone execution
 */
export async function runBridgeTests(driver: Browser): Promise<void> {
  console.log('\n' + '═'.repeat(60));
  console.log('🧪 BRIDGE FUNCTIONALITY TESTS');
  console.log('   Testing window.lighthouse.download.base64File()');
  console.log('   Testing window.lighthouse.clipboard.copyImage()');
  console.log('═'.repeat(60));

  // Verify bridge is available before running tests
  console.log('\n🔍 Verifying bridge availability...');
  const bridgeReady = await driver.execute(() => {
    try {
      return (
        typeof window.lighthouse !== 'undefined' &&
        typeof window.lighthouse.download?.base64File === 'function' &&
        typeof window.lighthouse.clipboard?.copyImage === 'function'
      );
    } catch (e) {
      return false;
    }
  });

  if (!bridgeReady) {
    console.log('❌ Bridge not initialized. Methods not available.');
    console.log('   URL:', await driver.execute(() => window.location.href));
    throw new Error(
      'Bridge methods not available. window.lighthouse.download.base64File or window.lighthouse.clipboard.copyImage is undefined. ' +
        'Ensure the app is logged in and portal is fully loaded.'
    );
  }
  console.log('✅ Bridge methods available');

  let counters: TestCounters = { passed: 0, failed: 0 };

  // ── Download Tests ─────────────────────────────────────────────
  console.log('\n📥 Download Base64 Tests');
  console.log('─'.repeat(50));

  counters = await runTest('Download valid PNG', () => testDownloadValidPng(driver), counters);
  counters = await runTest('Download valid PDF', () => testDownloadValidPdf(driver), counters);
  counters = await runTest(
    'Download with data URI prefix',
    () => testDownloadWithDataUriPrefix(driver),
    counters
  );
  counters = await runTest(
    'Filename collision handling',
    () => testFilenameCollision(driver),
    counters
  );
  counters = await runTest(
    'Empty filename rejection',
    () => testDownloadEmptyFilename(driver),
    counters
  );
  counters = await runTest(
    'Invalid base64 rejection',
    () => testDownloadInvalidBase64(driver),
    counters
  );
  counters = await runTest(
    'Missing base64Data rejection',
    () => testDownloadMissingBase64Data(driver),
    counters
  );

  // ── Clipboard Tests ───────────────────────────────────────────
  console.log('\n📋 Clipboard Copy Tests');
  console.log('─'.repeat(50));

  counters = await runTest('Copy valid PNG', () => testClipboardValidPng(driver), counters);
  counters = await runTest(
    'Copy with data URI prefix',
    () => testClipboardWithDataUriPrefix(driver),
    counters
  );
  counters = await runTest(
    'WebP format rejection',
    () => testClipboardWebpRejection(driver),
    counters
  );
  counters = await runTest(
    'Missing base64Data rejection',
    () => testClipboardMissingBase64Data(driver),
    counters
  );

  // ── Summary ────────────────────────────────────────────────────
  console.log('\n' + '═'.repeat(60));
  console.log(
    `📊 Bridge Tests Summary: ${counters.passed}/${counters.passed + counters.failed} passed`
  );

  if (counters.failed > 0) {
    console.log(`   ❌ ${counters.failed} test(s) failed`);
    console.log('═'.repeat(60));
    throw new Error(`${counters.failed} bridge test(s) failed`);
  } else {
    console.log('   ✅ All bridge tests passed');
    console.log('═'.repeat(60));
  }
}

// ── Standalone Execution ───────────────────────────────────────────

/**
 * Standalone execution entry point
 * Run with: npx tsx tests/bridge/bridge-functionality.spec.ts
 */
const isStandalone = process.argv[1]?.includes('bridge-functionality');

if (isStandalone) {
  (async () => {
    let testPassed = false;

    try {
      console.log('\n' + '═'.repeat(60));
      console.log('🔌 Bridge Tests - Standalone Mode');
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
      const driver = deviceManager.getDriver() as import('webdriverio').Browser;
      await runBridgeTests(driver);

      testPassed = true;
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      console.error('\n❌ Bridge tests failed:', errorMsg);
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
