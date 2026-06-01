/**
 * Zero Data + Demo Mode Flow Test
 *
 * Tests the complete flow for demo mode and zero data states:
 * 1. Verify demo data is present when logged out
 * 2. Login with phone number and OTP (manual OTP entry)
 * 3. Verify NoDataView appears on home screen (no connected sources)
 * 4. Navigate to settings and toggle demo mode ON
 * 5. Verify demo data (Acme) is displayed
 * 6. Toggle demo mode OFF and verify NoDataView returns
 *
 * Run: npx tsx tests/sanity/zero-data-demo-mode-flow.spec.ts
 */

import { Browser } from 'webdriverio';
import { deviceManager } from '../utils/driver/device-manager.js';
import { config, DEVICE_TYPE, isRealDevice } from '../config/test.config.js';
import { runLoginFlow } from '../helpers/login-flow.js';
import { wait, logStep, isVisible } from '../utils/element-helpers.js';
import { validateDemoModeUI, navigateToHomeScreen } from './helpers/demo-mode-helpers.js';
import { toggleDemoMode } from './helpers/acme-store-validation-helpers.js';
import { openSidebarAndSettings } from './helpers/merchant-shop-helpers.js';
import { TestReporter, cleanTestResults } from '../utils/test-reporter.js';
import { captureScreenshot } from '../utils/screenshot-helper.js';
import { startRecording, stopAndSaveRecording } from '../utils/recording-helper.js';
// Required for driver.execute()
declare const document: any;

// Test configuration
const TEST_PHONE_NUMBER = config.testData.newUserPhoneNumber;

// Clean previous test results
cleanTestResults();

// Initialize reporter
const reporter = new TestReporter('Zero Data + Demo Mode Flow Test');

/**
 * Print test header
 */
function printHeader(): void {
  console.log('\n' + '═'.repeat(60));
  console.log('🚀 ZERO DATA + DEMO MODE FLOW TEST');
  console.log('═'.repeat(60));
  console.log(`📱 App: ${config.app.displayName}`);
  console.log(`🔄 Flavor: ${config.app.flavor.toUpperCase()}`);
  console.log(`📦 Bundle ID: ${config.app.bundleId}`);
  console.log(`📞 Test Phone: ${TEST_PHONE_NUMBER}`);
  console.log(`📱 Device: ${config.device.name} (iOS ${config.device.platformVersion})`);
  console.log(
    `🔌 Device Type: ${DEVICE_TYPE.toUpperCase()} ${isRealDevice ? '(Physical Device)' : '(Simulator)'}`
  );
  console.log(`🆔 UDID: ${config.device.udid}`);
  console.log('═'.repeat(60) + '\n');

  // Set reporter metadata
  reporter.setDeviceInfo({
    name: config.device.name,
    udid: config.device.udid,
    platformVersion: config.device.platformVersion,
    deviceType: isRealDevice ? 'real' : 'simulator',
  });

  reporter.setAppInfo({
    displayName: config.app.displayName,
    bundleId: config.app.bundleId,
    flavor: config.app.flavor,
  });

  reporter.setMetadata({
    phoneNumber: TEST_PHONE_NUMBER,
    merchantName: 'N/A',
    shopName: 'N/A',
  });
}

/**
 * Helper to run a phase with error handling and reporting
 */
async function runPhase(
  driver: any,
  phaseName: string,
  phaseLogLabel: string,
  phaseAction: () => Promise<void>
): Promise<void> {
  logStep(phaseLogLabel, '🎬');
  reporter.startPhase(phaseName);

  try {
    await phaseAction();
    reporter.endPhase('passed');
    console.log(`✅ ${phaseName} - PASSED`);
  } catch (error) {
    // Capture screenshot on failure
    let screenshotPath: string | null = null;
    try {
      const screenshotName = `failure-${phaseName.toLowerCase().replace(/\s+/g, '-')}`;
      screenshotPath = await captureScreenshot(driver, screenshotName);
    } catch (screenshotError) {
      console.warn(
        `⚠️ Could not capture failure screenshot: ${(screenshotError as Error).message}`
      );
    }

    reporter.endPhase('failed', {
      error: (error as Error).message,
      screenshotPath: screenshotPath || undefined,
    });

    console.log(`❌ ${phaseName} - FAILED`);
    throw error;
  }
}

/**
 * Validate NoDataView is visible
 */
async function validateNoDataView(driver: Browser): Promise<void> {
  console.log('\n📦 Checking for main-container with NoDataView...');
  const mainContainer = await driver.$('.main-container');
  await mainContainer.waitForDisplayed({ timeout: 10000 });
  console.log('✅ Main container visible');

  // Check for no-data image
  console.log('🖼️  Checking for no-data image...');
  const noDataImage = await driver.$('[testid="img-no-data"]');
  await noDataImage.waitForDisplayed({ timeout: 5000 });
  console.log('✅ No-data image visible');

  // Check for heading
  console.log('📝 Checking for no-data heading...');
  const noDataHeading = await driver.$('[testid="no-data-view-heading"]');
  await noDataHeading.waitForDisplayed({ timeout: 5000 });
  const headingText = await noDataHeading.getText();
  console.log(`✅ No-data heading visible: "${headingText}"`);

  // Check for description
  console.log('📄 Checking for no-data description...');
  const noDataDescription = await driver.$('[testid="no-data-view-description"]');
  await noDataDescription.waitForDisplayed({ timeout: 5000 });
  const descriptionText = await noDataDescription.getText();
  console.log(`✅ No-data description visible: "${descriptionText}"`);

  console.log('\n✅ NoDataView verified - user has no connected data sources');
}


/**
 * Verify demo mode is active (NoDataView hidden, demo data UI present)
 */
async function verifyDemoModeActive(driver: Browser): Promise<void> {
  console.log('\n🎭 Validating demo mode is active...');
  await wait(3000);

  // Verify NoDataView is hidden
  const noDataHeading = await driver.$('[testid="no-data-view-heading"]');
  const noDataViewVisible = await noDataHeading.isDisplayed().catch(() => false);

  if (noDataViewVisible) {
    throw new Error('❌ NoDataView still visible - demo mode not working');
  }
  console.log('✅ NoDataView hidden - demo mode is active');

  // Check for demo data indicators
  const merchantInitialVisible = await isVisible(driver, '[data-pw="v2-merchant-initial"]');
  if (merchantInitialVisible) {
    console.log('✅ Demo data UI elements present');
  } else {
    throw new Error('❌ Demo data UI not visible');
  }
}

/**
 * Main test function
 */
async function runZeroDataDemoModeTest(): Promise<void> {
  const startTime = Date.now();
  let testPassed = false;
  let driver: any = null;

  printHeader();

  try {
    // ═══════════════════════════════════════════════════════════════════════
    // PHASE 1: Initial Setup & Demo Data Verification (Logged Out)
    // ═══════════════════════════════════════════════════════════════════════
    await runPhase(
      driver!,
      'Initial Setup & Demo Data Verification',
      'PHASE 1: VERIFYING DEMO DATA (LOGGED OUT STATE)',
      async () => {
        // Connect to device and launch app
        driver = await deviceManager.connect();

        // Wait for app to load
        await wait(8000);

        // Start recording
        await startRecording(driver, {
          timeLimit: 600,
          videoQuality: 'medium',
        });

        // Handle notification permission if present
        console.log('\n🔔 Checking for notification permission...');
        try {
          // Look for "Allow" button using iOS predicate
          const allowButton = await driver.$('-ios predicate string:label == "Allow"');
          const exists = await allowButton.isExisting();
          if (exists) {
            await allowButton.click();
            console.log('✅ Notification permission granted');
            await wait(2000);
          } else {
            console.log('ℹ️  No notification popup detected');
          }
        } catch {
          console.log('ℹ️  No notification popup detected');
        }

        // Switch to WebView context
        console.log('\n🔄 Switching to WebView...');
        await deviceManager.switchToWebView();
        console.log('✅ WebView context acquired');
        await wait(3000);

        // Validate demo mode UI
        await validateDemoModeUI(driver);
        console.log('✅ Demo mode UI validated (logged out state)');
      }
    );

    // ═══════════════════════════════════════════════════════════════════════
    // PHASE 2: Login Flow
    // ═══════════════════════════════════════════════════════════════════════
    await runPhase(driver!, 'Login Flow', 'PHASE 2: PERFORMING LOGIN FLOW', async () => {
      // Click Get Started button if visible
      console.log('\n🔼 Clicking Get Started to go to login...');
      try {
        const getStartedBtn = await driver!.$('//*[contains(text(),"Get started")]');
        await getStartedBtn.waitForDisplayed({ timeout: 5000 });
        const isGetStartedVisible = await getStartedBtn.isDisplayed();
        if (isGetStartedVisible) {
          await getStartedBtn.click();
          console.log('✅ Get Started button clicked');
          await wait(2000);
        }
      } catch {
        console.log('ℹ️  Get Started button not found - may already be on login page');
      }

      // Run login flow (will wait for manual OTP entry)
      await runLoginFlow(driver!, TEST_PHONE_NUMBER);
      console.log('✅ Login completed successfully');

      await wait(3000);
    });

    // ═══════════════════════════════════════════════════════════════════════
    // PHASE 3: Verify NoDataView (No Connected Sources)
    // ═══════════════════════════════════════════════════════════════════════
    await runPhase(
      driver!,
      'NoDataView Verification',
      'PHASE 3: VERIFYING NO-DATA VIEW (NO CONNECTED SOURCES)',
      async () => {
        await validateNoDataView(driver!);
      }
    );

    // ═══════════════════════════════════════════════════════════════════════
    // PHASE 4: Navigate to Settings
    // ═══════════════════════════════════════════════════════════════════════
    await runPhase(driver!, 'Navigate to Settings', 'PHASE 4: NAVIGATING TO SETTINGS', async () => {
      await openSidebarAndSettings(driver!);
    });

    // ═══════════════════════════════════════════════════════════════════════
    // PHASE 5: Toggle Demo Mode ON & Verify Demo Data
    // ═══════════════════════════════════════════════════════════════════════
    await runPhase(
      driver!,
      'Enable Demo Mode & Verify',
      'PHASE 5: TOGGLING DEMO MODE ON',
      async () => {
        // Toggle demo mode ON
        await toggleDemoMode(driver!, true);
        console.log('✅ Demo mode enabled');

        // Navigate back to home
        console.log('\n Navigating back to home screen (Phase 5)...');
        await wait(1000);
        // Step 1: Settings back button -> /ai (Home)
        await driver!.execute(() => {
          const backBtn = document.querySelector('[data-pw="settings-back-button"]');
          if (backBtn) (backBtn as any).click();
        });
        await wait(2000);

        // Verify demo mode is active
        await verifyDemoModeActive(driver!);
      }
    );

    // ═══════════════════════════════════════════════════════════════════════
    // PHASE 6: Toggle Demo Mode OFF & Verify NoDataView Returns
    // ═══════════════════════════════════════════════════════════════════════
    await runPhase(
      driver!,
      'Disable Demo Mode & Verify NoDataView',
      'PHASE 6: TOGGLING DEMO MODE OFF',
      async () => {
        // Open settings again
        await openSidebarAndSettings(driver!);

        // Toggle demo mode OFF
        await toggleDemoMode(driver!, false);
        console.log('✅ Demo mode disabled');

        // Navigate back to home
        console.log('\n Navigating back to home screen (Phase 6)...');
        await wait(1000);
        // Step 1: Settings back button -> /ai (Home)
        await driver!.execute(() => {
          const backBtn = document.querySelector('[data-pw="settings-back-button"]');
          if (backBtn) (backBtn as any).click();
        });
        await wait(2000);

        // Verify NoDataView is back
        console.log('\n📦 Verifying NoDataView is back after disabling demo mode...');
        await wait(2000);
        const noDataHeading = await driver!.$('[testid="no-data-view-heading"]');
        await noDataHeading.waitForDisplayed({ timeout: 5000 });
        console.log('✅ NoDataView visible again - demo mode disabled correctly!');
      }
    );

    testPassed = true;
  } catch (error) {
    console.error('\n❌ TEST FAILED:', (error as Error).message);
    throw error;
  } finally {
    // Stop recording and save
    let recordingPath: string | null = null;
    try {
      if (driver) {
        const recordingName = `zero-data-demo-mode-test-${testPassed ? 'pass' : 'fail'}`;
        recordingPath = await stopAndSaveRecording(driver, recordingName);
        if (recordingPath) {
          reporter.setRecordingPath(recordingPath);
        }
      }
    } catch (recordingError) {
      console.warn(`⚠️ Could not save recording: ${(recordingError as Error).message}`);
    }

    // Cleanup driver
    await deviceManager.close();
    console.log('✅ Test cleanup complete');

    const duration = Date.now() - startTime;

    // Generate HTML report
    try {
      const reportPath = await reporter.generateReport({
        openOnFailure: true,
        embedScreenshots: true,
      });
      console.log(`📊 Test report: ${reportPath}`);

      // Open recording if available
      if (recordingPath) {
        console.log(`🎬 Screen recording: ${recordingPath}`);
      }
    } catch (reportError) {
      console.error(`⚠️ Failed to generate report: ${(reportError as Error).message}`);
    }

    // Print summary
    console.log('\n' + '═'.repeat(60));
    if (testPassed) {
      console.log('🎉 ALL TEST PHASES COMPLETED SUCCESSFULLY');
      console.log('═'.repeat(60));
      console.log('✅ Phase 1: Demo data when logged out - PASSED');
      console.log('✅ Phase 2: Login with phone number - PASSED');
      console.log('✅ Phase 3: NoDataView verification - PASSED');
      console.log('✅ Phase 4: Navigate to settings - PASSED');
      console.log('✅ Phase 5: Demo mode toggle ON + verify demo data - PASSED');
      console.log('✅ Phase 6: Demo mode toggle OFF + verify NoDataView - PASSED');
    } else {
      console.log('❌ TEST FAILED - See errors above');
    }
    console.log(`⏱️  Duration: ${(duration / 1000).toFixed(1)}s`);
    console.log('═'.repeat(60) + '\n');

    // Exit with appropriate code
    process.exit(testPassed ? 0 : 1);
  }
}

// Run the test
runZeroDataDemoModeTest().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
