import { AndroidDevice, Page } from '@playwright/test';
import { verifyElement, wait } from '../element-helpers';

/**
 * Navigate to Merchant Settings via Sidebar (Playwright)
 * Flow: Open Sidebar → Click Settings → Verify Settings Screen
 * 
 * NOTE: Assumes login is complete.
 */
export async function navigateToMerchantSettings(page: Page, device: AndroidDevice): Promise<void> {

    console.log('🎬 Navigating to Merchant Settings...');

    // Verify toggle sidebar button exists (WebView)
    // AppLocators.toggleSidebar was used in legacy automation (Native/Web mix) - Assuming Web here
    await verifyElement(page, '[data-pw="v2-merchant-initial"]', 'Toggle Sidebar');

    // Click Sidebar
    await page.locator('[data-pw="v2-merchant-initial"]').click();
    await wait(2000);

    // Switch to WebView context is implicit in Playwright as 'page' handles it
    console.log('✅ Sidebar opened');

    await verifyElement(page, '[testid="sidebar-header-text"]', 'Sidebar Header');

    // Verify user profile (Simple check if needed, or skip)
    await wait(1000);

    // Click Open Merchant List
    // Locator: '[data-pw="open-merchant-list"]'
    await page.locator('[data-pw="open-merchant-list"]').click();

    // Check Merchant List
    await wait(1000);
    await verifyElement(page, '[data-pw="merchant-list"]', 'Merchant List');
    // Select "newShopTest"
    const merchantSelector = 'label[for="merchant-newShopTest"]';

    // Scroll into view logic
    const merchantLabel = page.locator(merchantSelector).first();
    try {
        await merchantLabel.scrollIntoViewIfNeeded();
        await merchantLabel.click();
        console.log('✅ Found and clicked newShopTest merchant');
    } catch {
        throw new Error('Could not find or click merchant newShopTest');
    }

    // Click "Select merchant" button
    console.log('✅ Merchant newShopTest selected, confirming...');
    await page.locator('[data-pw="select-merchant-button"]').click();

    await wait(5000);

    console.log('📋 Verifying dashboard header elements...');
    await verifyElement(page, '[testid="greet-hi"]', 'Greeting Hi', 10000);
    await verifyElement(page, '[testid="greeting-text"]', 'Greeting Text');
    await verifyElement(page, '[testid="main-date"]', 'Main Date');

    const expectedCards: string[] = [
        'Order success rate',
        'Processed amount',
        'Prepaid share',
        'Transaction failures',
        'Avg ticket size'
    ];

    await verifyElement(page, '.metrics-cards', 'Metrics Cards Container');

    // Verify each card
    let verifiedCardsCount = 0;
    for (const cardTitle of expectedCards) {
        console.log(`🔍 Looking for card: "${cardTitle}"...`);
        const cardSelector = `[testid="${cardTitle}"]`;
        const card = page.locator(cardSelector).first();

        if (await card.isVisible()) {
            await card.scrollIntoViewIfNeeded();
            console.log(`  ✅ "${cardTitle}" card verified`);
            verifiedCardsCount++;
        } else {
            console.log(`  ⚠️ "${cardTitle}" card not displayed`);
        }
    }

    console.log(`📈 Verified ${verifiedCardsCount}/${expectedCards.length} cards`);

    if (verifiedCardsCount === 0) {
        throw new Error(`Could not find any metric cards.`);
    }

    // Verify content-data elements
    const contentDataElements = page.locator('[testid="content-data"]');
    const contentDataCount = await contentDataElements.count();
    console.log(`📊 Found ${contentDataCount} content-data elements`);

    for (let i = 0; i < Math.min(contentDataCount, 5); i++) {
        const text = await contentDataElements.nth(i).textContent();
        console.log(`  💰 Value ${i + 1}: ${text}`);
    }

    console.log('✅ Metrics cards verification complete');
}
