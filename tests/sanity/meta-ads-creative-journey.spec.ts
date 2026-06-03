/**
 * Meta Ads Creative Journey Test - iOS (BZ-2419)
 *
 * Five scenarios all converging on the `create_ad` HITL confirmation card,
 * verifying that the meta-ads-server `create_ad` tool is reachable from every
 * input modality:
 *   1. AI-generated image  -> Meta image ad
 *   2. Provided image URL  -> Meta image ad
 *   3. Provided image URLs -> Meta carousel ad (4 cards)
 *   4. Uploaded image file -> Meta image ad
 *   5. AI-generated video  -> Meta video ad
 *
 * Each scenario lets the HITL auto-approve — real ads are created on the
 * test merchant's Meta account.
 *
 * Prerequisites on the configured TEST_MERCHANT:
 *   - Meta data source connected
 *   - At least one existing campaign and ad set on the Meta account
 *     (the AI picks these automatically — scenarios do NOT create new campaigns
 *     or ad sets, they only create ads inside existing ones)
 *   - Ad set "April Shinchan AdSet - All India 18-35" is the expected target
 *
 * Run: npx tsx tests/sanity/meta-ads-creative-journey.spec.ts
 *
 * Reports:
 * - HTML report saved to test-results/reports/
 * - Auto-opens in Chrome on failure
 * - Screenshots attached for failed phases
 * - Screen recording for full session
 */

import { deviceManager, DeviceManager } from '../utils/driver/device-manager.js';
import { config, DEVICE_TYPE, isRealDevice } from '../config/test.config.js';
import { runLoginFlow, validateLoggedIn } from '../helpers/login-flow.js';
import { wait, logStep, isVisible } from '../utils/element-helpers.js';
import { AppLocators } from '../locators/app.locators.js';
import { WarningTracker } from '../utils/warning-tracker.js';

import { openDataSourcesFromSettings } from './helpers/merchant-shop-helpers.js';
import { navigateToHomeScreen } from './helpers/demo-mode-helpers.js';
import { ensureMetaConnected } from '../utils/playwright-helpers/data-sources.js';
import { runMetaAdsCreativeScenario, getScenarios } from './helpers/meta-ads-creative-helpers.js';

import { TestReporter, cleanTestResults } from '../utils/test-reporter.js';
import { captureScreenshot } from '../utils/screenshot-helper.js';
import { startRecording, stopAndSaveRecording } from '../utils/recording-helper.js';

import { execSync } from 'child_process';

const TEST_PHONE_NUMBER = config.testData.phoneNumber;
const TARGET_MERCHANT = config.merchant.name;
const TARGET_SHOP = config.merchant.shop;

cleanTestResults();

const reporter = new TestReporter('Meta Ads Creative Journey - iOS (BZ-2419)');

const printHeader = (): void => {
  console.log('\n' + '='.repeat(60));
  console.log('STARTING META ADS CREATIVE JOURNEY TEST - iOS (BZ-2419)');
  console.log('='.repeat(60));
  console.log(`App: ${config.app.displayName}`);
  console.log(`Flavor: ${config.app.flavor.toUpperCase()}`);
  console.log(`Bundle ID: ${config.app.bundleId}`);
  console.log(`Test Phone: ${TEST_PHONE_NUMBER}`);
  console.log(`Target Merchant: ${TARGET_MERCHANT}`);
  console.log(`Target Shop: ${TARGET_SHOP}`);
  console.log(`Device: ${config.device.name} (iOS ${config.device.platformVersion})`);
  console.log(
    `Device Type: ${DEVICE_TYPE.toUpperCase()} ${isRealDevice ? '(Physical Device)' : '(Simulator)'}`
  );
  console.log(`UDID: ${config.device.udid}`);
  console.log('='.repeat(60) + '\n');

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
    merchantName: TARGET_MERCHANT,
    shopName: TARGET_SHOP,
  });
};

const printSummary = (passed: boolean, duration: number): void => {
  console.log('\n' + '='.repeat(60));
  if (passed) {
    console.log('META ADS CREATIVE JOURNEY PASSED');
  } else {
    console.log('META ADS CREATIVE JOURNEY FAILED');
  }
  console.log(`Duration: ${(duration / 1000).toFixed(1)}s`);
  console.log('='.repeat(60) + '\n');
};

const runPhase = async (
  phaseName: string,
  phaseLogLabel: string,
  phaseAction: () => Promise<void>
): Promise<void> => {
  logStep(phaseLogLabel, '>'.repeat(20));
  WarningTracker.setPhase(phaseLogLabel);
  reporter.startPhase(phaseName);

  try {
    await phaseAction();
    reporter.endPhase('passed');
  } catch (error) {
    if (DeviceManager.isWdaConnectionError(error)) {
      console.log(`\nWDA connection lost during ${phaseName} - attempting recovery...`);
      try {
        await deviceManager.recoverWdaConnection();
        console.log(`Retrying ${phaseName} after WDA recovery...`);
        logStep(`${phaseLogLabel} (RETRY)`, '*'.repeat(10));

        await phaseAction();
        reporter.endPhase('passed');
        console.log(`${phaseName} succeeded after WDA recovery`);
        return;
      } catch (retryError) {
        console.error(
          `${phaseName} failed again after WDA recovery: ${(retryError as Error).message}`
        );
        let screenshotPath: string | null = null;
        try {
          const driver = deviceManager.getDriver() as any;
          const screenshotName = `failure-${phaseName.toLowerCase().replace(/\s+/g, '-')}`;
          screenshotPath = await captureScreenshot(driver, screenshotName);
        } catch (screenshotError) {
          console.warn(
            `Could not capture failure screenshot: ${(screenshotError as Error).message}`
          );
        }
        reporter.endPhase('failed', {
          error: `WDA recovery attempted but phase still failed: ${(retryError as Error).message}`,
          screenshotPath: screenshotPath || undefined,
        });
        throw retryError;
      }
    }

    let screenshotPath: string | null = null;
    try {
      const driver = deviceManager.getDriver() as any;
      const screenshotName = `failure-${phaseName.toLowerCase().replace(/\s+/g, '-')}`;
      screenshotPath = await captureScreenshot(driver, screenshotName);
    } catch (screenshotError) {
      console.warn(`Could not capture failure screenshot: ${(screenshotError as Error).message}`);
    }

    reporter.endPhase('failed', {
      error: (error as Error).message,
      screenshotPath: screenshotPath || undefined,
    });

    throw error;
  }
};

const runMetaCreativeJourneyTest = async (): Promise<void> => {
  const startTime = Date.now();
  let testPassed = false;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let driver: any = null;

  printHeader();

  try {
    // =========================================================================
    // PHASE 1: App Launch (connect, switch to WebView, start recording)
    // =========================================================================
    await runPhase('App Launch', 'PHASE 1: APP LAUNCH', async () => {
      await deviceManager.connect();
      await wait(8000);
      await deviceManager.switchToWebView();
      driver = deviceManager.getDriver();

      console.log('Starting screen recording...');
      await startRecording(driver, {
        timeLimit: 1800, // 30 min — full creative journey can run long
        videoQuality: 'medium',
      });

      await wait(3000);
    });

    // =========================================================================
    // PHASE 2: Login
    // =========================================================================
    await runPhase('Login', 'PHASE 2: LOGIN', async () => {
      driver = deviceManager.getDriver();
      await runLoginFlow(driver, TEST_PHONE_NUMBER);

      console.log('Re-connecting to WebView after login...');
      await wait(3000);
      await deviceManager.switchToWebView();

      await validateLoggedIn(driver);

      const merchantInitialVisible = await isVisible(driver, AppLocators.home.merchantInitial);
      if (merchantInitialVisible) {
        console.log('Home screen loaded - Merchant initial visible');
      }
    });

    // =========================================================================
    // PHASE 3: Ensure Meta Connected (sidebar -> settings -> data sources;
    // ensureMetaConnected is idempotent — runs setupMetaDataSource only when
    // Meta source is not already connected)
    // =========================================================================
    await runPhase('Ensure Meta Connected', 'PHASE 3: ENSURE META CONNECTED', async () => {
      driver = deviceManager.getDriver();
      await deviceManager.switchToWebView();
      driver = deviceManager.getDriver();
      await wait(1000);

      await openDataSourcesFromSettings(driver);
      await ensureMetaConnected(driver);

      // Close the data sources / settings drawer so we land back on AI home
      try {
        const dsBackVisible = await isVisible(driver, AppLocators.dataSources.dataSourceBackButton);
        if (dsBackVisible) {
          await driver.$(AppLocators.dataSources.dataSourceBackButton).click();
          await wait(500);
        }
      } catch {
        // not in data sources view
      }
      try {
        const settingsBackVisible = await isVisible(driver, AppLocators.settings.backButtonTestId);
        if (settingsBackVisible) {
          await driver.$(AppLocators.settings.backButtonTestId).click();
          await wait(500);
        }
      } catch {
        // not in settings view
      }
      try {
        const sidebarCloseVisible = await isVisible(driver, AppLocators.sidebar.closeSidebar);
        if (sidebarCloseVisible) {
          await driver.$(AppLocators.sidebar.closeSidebar).click();
          await wait(500);
        }
      } catch {
        // sidebar already closed
      }

      await navigateToHomeScreen(driver);
      await wait(1500);
    });

    // =========================================================================
    // PHASE 4-8: Five creative-journey scenarios
    // =========================================================================
    const scenarios = getScenarios();
    for (let scenarioIdx = 0; scenarioIdx < scenarios.length; scenarioIdx++) {
      const scenario = scenarios[scenarioIdx];
      const phaseLabel = `PHASE ${4 + scenarioIdx}: ${scenario.name.toUpperCase()}`;
      const phaseName = `Scenario ${scenarioIdx + 1}: ${scenario.name}`;

      await runPhase(phaseName, phaseLabel, async () => {
        driver = deviceManager.getDriver();

        // Each scenario starts on AI home with a fresh chat session.
        // chatStore.clearHistory() runs on every query submit + new conversationId
        // is generated, so navigating back to AI home guarantees isolation.
        await deviceManager.switchToWebView();
        driver = deviceManager.getDriver();
        await wait(1000);

        await navigateToHomeScreen(driver);
        await wait(1500);

        await runMetaAdsCreativeScenario(driver, scenario);
      });
    }

    console.log(`\n${'='.repeat(60)}`);
    console.log('META ADS CREATIVE JOURNEY COMPLETED SUCCESSFULLY!');
    console.log(`${'='.repeat(60)}\n`);

    WarningTracker.printSummary();

    testPassed = true;
  } catch (error) {
    console.error('\nTEST FAILED:', (error as Error).message);
    console.error((error as Error).stack);
    WarningTracker.printSummary();
  } finally {
    let recordingPath: string | null = null;
    try {
      if (driver) {
        const recordingName = `meta-ads-creative-journey-${testPassed ? 'pass' : 'fail'}`;
        recordingPath = await stopAndSaveRecording(driver, recordingName);
        if (recordingPath) {
          reporter.setRecordingPath(recordingPath);
        }
      }
    } catch (recordingError) {
      console.warn(`Could not save recording: ${(recordingError as Error).message}`);
    }

    await deviceManager.close();

    const duration = Date.now() - startTime;
    printSummary(testPassed, duration);

    try {
      const reportPath = await reporter.generateReport({
        openOnFailure: true,
        embedScreenshots: true,
      });
      console.log(`Test report: ${reportPath}`);

      if (recordingPath) {
        console.log(`Screen recording: ${recordingPath}`);
        if (!testPassed) {
          try {
            execSync(`open "${recordingPath}"`, { stdio: 'ignore' });
            console.log('   Recording opened in QuickTime');
          } catch {
            console.log(`   Open with: open "${recordingPath}"`);
          }
        }
      }
    } catch (reportError) {
      console.error(`Failed to generate report: ${(reportError as Error).message}`);
    }

    process.exit(testPassed ? 0 : 1);
  }
};

// This spec is iOS-only (BZ-2419). Skip if running on Android.
const _platform = process.env.PLATFORM ?? 'ios';
if (_platform === 'android') {
  console.log('ℹ️ sanity/meta-ads-creative-journey.spec.ts is iOS-only — skipping on Android.');
  process.exit(0);
}

runMetaCreativeJourneyTest();
