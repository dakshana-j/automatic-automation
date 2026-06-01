import { Page, AndroidDevice } from '@playwright/test';
import { setupShopifyDataSource } from '../../utils/playwright-helpers/data-sources';

export async function ensureShopifyConnected(page: Page, device: AndroidDevice) {
  const shopifySource = page.locator('[data-pw="source-name-Shopify"]');
  const isVisible = await shopifySource.isVisible();

  if (isVisible) {
    console.log('✅ Shopify data source already connected');
  } else {
    await setupShopifyDataSource(page, device);
  }
}
