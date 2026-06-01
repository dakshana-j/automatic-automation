/**
 * Meta Ads Creative Journey E2E — Android port of
 *   lighthouse-ios/tests/sanity/meta-ads-creative-journey.spec.ts (BZ-2810)
 *
 * Five scenarios all converging on the `create_ad` HITL confirmation card,
 * each letting the HITL auto-approve so a real ad is created on the test
 * merchant's Meta account. All ads use Status: PAUSED.
 *
 * Prerequisites on the configured TEST_MERCHANT:
 *   - Meta data source connected
 *   - At least one existing campaign and ad set on the Meta account
 *     (the AI picks these automatically — scenarios do NOT create new
 *      campaigns or ad sets, only ads inside existing ones)
 *
 * Run: APP_FLAVOR=local TEST_PHONE_NUMBER=... pnpm test:sanity:meta-creative
 */

import { test,  Page } from '@playwright/test';
import { deviceManager, getCurrentAppInfo, isFreshInstallEnabled } from '../utils/driver/device-manager';
import { runLoginFlow } from '../utils/playwright-helpers/login-screen';
import { runMetaAdsCreativeScenario, getScenarios } from './helpers/metaAdsCreativeJourney';

const TEST_PHONE_NUMBER = process.env.TEST_PHONE_NUMBER;
if (!TEST_PHONE_NUMBER) {
  throw new Error('TEST_PHONE_NUMBER environment variable is required but not set');
}

test.describe.configure({ mode: 'serial' });

test.describe('Meta Ads Creative Journey E2E (BZ-2810)', () => {
  let device: any;
  let page: Page;
  const appInfo = getCurrentAppInfo();

  test.beforeAll(async () => {
    console.log('\n🚀 Setting up Meta Ads Creative Journey test...\n');
    console.log(`📱 App: ${appInfo.name}`);
    console.log(`🔄 Fresh Install: ${isFreshInstallEnabled()}`);
    console.log(`📞 Test Phone: ${TEST_PHONE_NUMBER}\n`);

    device = await deviceManager.connect();

    // Keep the emulator awake for the full run — image/video gen scenarios can
    // sit idle for 60-120s, during which the screen-off → ADB-disconnect chain
    // dropped scenario 2 (port 5037 ETIMEDOUT). Same pattern as sanity-flow.
    await deviceManager.runShellCommand?.('svc power stayon true').catch(() => {});

    await deviceManager.launchApp(isFreshInstallEnabled());
    await new Promise((resolve) => setTimeout(resolve, 5000));

    console.log('🌐 Acquiring WebView page...');
    page = await deviceManager.getWebViewPage();
    console.log('✅ WebView page acquired');

    await page.waitForTimeout(3000);

    // Demo-home detection: when the WebView lands on
    // /ai?demoMode=true&cookieExpired=1 (no auth cookie), the AI home renders
    // with a "Log in now!" prompt card. If that card is visible we need to
    // open LoginModal via the sidebar (mirroring sanity-flow.spec.ts PHASE 2)
    // and run the full phone+OTP flow. If it's NOT visible we're already
    // authenticated from a prior run (cookies persist when
    // FRESH_INSTALL_APP=false) — skip login entirely.
    const loginPromptCard = page.locator('[data-pw="login-prompt-card"]').first();
    const needsLogin = (await loginPromptCard.count()) > 0 && (await loginPromptCard.isVisible());

    if (needsLogin) {
      console.log('💡 Demo-home detected — opening LoginModal via sidebar');
      await page.locator('[data-pw="v2-merchant-initial"]').first().click();
      await page.waitForTimeout(2000);
      await page.locator('[data-pw="login-button"]').nth(1).click();
      await page.waitForTimeout(1500);

      console.log('🔐 Running login flow...');
      await runLoginFlow(page, device, TEST_PHONE_NUMBER);
      console.log('✅ Login complete');
    } else {
      console.log('🔓 Already authenticated (cookies persisted) — skipping login flow');
    }

    await page.waitForTimeout(5000);

    console.log('💬 Entering chat mode...');
    try {
      await page.locator('[data-pw="ask-follow-up-questions"]').click();
      await page.waitForTimeout(2000);
      console.log('✅ Chat mode activated');
    } catch {
      console.log('⚠️ Could not find chat input, continuing anyway...');
    }
  });

  test.afterAll(async () => {
    console.log('\n🧹 Cleaning up...');
    await device?.shell('svc power stayon false').catch(() => {});
    await deviceManager.close();
    console.log('✅ Cleanup complete\n');
  });

  // Per-scenario timeouts: scenario.hitlTimeoutMs covers HITL appearance,
  // +90s headroom covers the 30s auto-approve completion + 30s post-scenario
  // settle window + setup overhead.
  for (const scenario of getScenarios()) {
    test(scenario.name, async () => {
      test.setTimeout(scenario.hitlTimeoutMs + 90_000);
      await runMetaAdsCreativeScenario(page, scenario);
    });
  }
});
