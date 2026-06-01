import { Page, AndroidDevice } from '@playwright/test';
import { setupGoogleDataSource } from '../../utils/playwright-helpers/data-sources';

export async function ensureGoogleConnected(page: Page, device: AndroidDevice) {
  const googleSource = page.locator('[data-pw="source-name-Google"]');
  const isConnected = await googleSource.isVisible();
  
  if (isConnected) {
    console.log('✅ Google data source already connected');
  } else {
    await setupGoogleDataSource(page, device);
  }
}
