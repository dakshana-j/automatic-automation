/**
 * New User Login Flow Test - Playwright Android
 */

import { test,  Page } from '@playwright/test';
import { deviceManager, getCurrentAppInfo, isFreshInstallEnabled } from '../utils/driver/device-manager';
import { runNewUserLoginFlow } from '../utils/playwright-helpers/new-user-login';

const TEST_PHONE_NUMBER = process.env.TEST_PHONE_NUMBER || '8583021946';

test.describe('New User Login Flow Tests', () => {
    let device: any;
    let page: Page;
    const appInfo = getCurrentAppInfo();

    test.beforeAll(async () => {
        console.log(`🚀 Starting New User Login Flow Test`);
        console.log(`📱 App: ${appInfo.name}`);
        console.log(`🔄 Fresh Install: ${isFreshInstallEnabled()}`);

        device = await deviceManager.connect();
        await deviceManager.launchApp(isFreshInstallEnabled());
    });

    test.afterAll(async () => {
        await deviceManager.close();
        console.log('✅ Test cleanup complete');
    });

    test('New User Login & Data Source Setup', async () => {
        console.log(`\n🎬 ===== NEW USER LOGIN FLOW =====`);

        await deviceManager.wait(5000);

        // Get WebView page
        console.log('🔄 Getting WebView page...');
        page = await deviceManager.getWebViewPage();
        console.log('✅ WebView page acquired');
        await deviceManager.wait(2000);

        // Handle potential notification popup (Native)
        await deviceManager.handleNotificationPermission();

        // Run Full Flow
        await runNewUserLoginFlow(page, device, TEST_PHONE_NUMBER);

        console.log('\n✅ New User Login Flow Completed Successfully!');
    });
});
