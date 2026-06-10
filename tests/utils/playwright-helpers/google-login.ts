import { Page } from '@playwright/test';
import { AppLocators } from '../../locators/app.locators';
import { verifyElement } from '../element-helpers';

/**
 * Validate that the Google login button is visible on the login screen.
 */
export async function validateGoogleLoginButton(page: Page): Promise<void> {
    await verifyElement(page, AppLocators.googleLoginButton, 'Google login button', 10000);
    console.log('✅ Google login button is visible');
}
