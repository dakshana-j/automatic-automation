/**
 * Data Sources Test - Playwright Android
 */

import { test,  Page } from '@playwright/test';
import { deviceManager, getCurrentAppInfo, isFreshInstallEnabled } from '../utils/driver/device-manager';
import {
  validateUI,
  setupGoogleDataSource,
  checkGoogleTools,
  navigateBackToDataSources,
  setupShopifyDataSource,
  checkShopifyTools,
  setupMetaDataSource,
  checkMetaTools,
  deleteSources
} from '../utils/playwright-helpers/data-sources';

test.describe('Data Sources Tests', () => {
  let device: any;
  let page: Page;
  const appInfo = getCurrentAppInfo();

  test.beforeAll(async () => {
    console.log(`🚀 Starting Data Sources Test`);
    console.log(`📱 App: ${appInfo.name}`);
    console.log(`🔄 Fresh Install: ${isFreshInstallEnabled()}`);

    device = await deviceManager.connect();
    await deviceManager.launchApp(isFreshInstallEnabled());
  });

  test.afterAll(async () => {
    await deviceManager.close();
    console.log('✅ Test cleanup complete');
  });

  test('Verify data sources setup flow', async () => {
    console.log(`\n🎬 ===== DATA SOURCES TEST =====`);

    await deviceManager.wait(5000);

    // Get WebView page
    console.log('🔄 Getting WebView page...');
    page = await deviceManager.getWebViewPage();
    console.log('✅ WebView page acquired');
    await deviceManager.wait(2000);

    // Execute test flow sequentially
    await validateUI(page, device);

    await setupGoogleDataSource(page, device);
    await checkGoogleTools(page);
    await navigateBackToDataSources(page, device);

    await setupShopifyDataSource(page, device);
    await checkShopifyTools(page);
    await navigateBackToDataSources(page, device);

    await setupMetaDataSource(page, device);
    await checkMetaTools(page);
    await navigateBackToDataSources(page, device);

    await deleteSources(page, device);

    console.log('\n✅ Data Sources Test Completed Successfully!');
  });
});
