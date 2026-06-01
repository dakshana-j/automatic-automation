import { Page } from '@playwright/test';
import { setupMetaDataSource } from '../../utils/playwright-helpers/data-sources';

export async function ensureMetaConnected(page: any, device?: any) {
  const metaSource = (page as Page).locator
    ? (page as Page).locator('[data-pw="source-name-Facebook"]')
    : null;
  const isConnected = metaSource ? await metaSource.isVisible() : false;
  
  if (isConnected) {
    console.log('✅ Meta data source already connected');
  } else {
    await setupMetaDataSource(page, device);
  }
}
