import { Page, expect } from '@playwright/test';
import { AppLocators } from '../../locators/app.locators';

/**
 * Validate that the Google login button is visible on the login screen
 */
export async function validateGoogleLoginButton(page: Page): Promise<void> {
    await expect(page.locator(AppLocators.googleLoginButton).first()).toBeVisible();
    console.log('✅ Google login button is visible');
}
