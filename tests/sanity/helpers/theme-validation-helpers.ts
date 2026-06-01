/**
 * Theme Validation Helpers
 * Handles Classy ↔ Breezy theme switching and UI verification
 */

import { Page, expect } from '@playwright/test';
import { expectVisible } from './ios-safe-expect.js';

export type ThemeType = 'classy' | 'breezy';

/**
 * Opens the vibe selection modal from settings
 */
export async function openVibeModal(page: Page): Promise<void> {
  console.log('\n🎨 Opening Vibe modal...');
  
  // Try data-pw locator first
  const vibeLabel = page.locator('[data-pw="vibe-label"]');
  if (await vibeLabel.isVisible()) {
    await vibeLabel.click();
    await page.waitForTimeout(500);
    console.log('✅ Clicked vibe setting (data-pw)');
  } else {
    // Fallback: find Vibe button via evaluate (getByRole not available on iOS proxy)
    const vibeButton = page.locator('[data-pw="vibe-label"]');
    if (await vibeButton.isVisible()) {
      await vibeButton.click();
    } else {
      await (page as any).evaluate(() => {
        const btn = Array.from(document.querySelectorAll('button')).find(b => /^Vibe /i.test(b.innerText || b.textContent || ''));
        (btn as HTMLButtonElement | undefined)?.click();
      });
    }
    await page.waitForTimeout(500);
    console.log('✅ Clicked vibe setting (evaluate fallback)');
  }
  
  // Verify modal opened
  await expectVisible(page, '[data-pw="vibes-list"]');
  console.log('✅ Vibe modal opened');
}

/**
 * Selects a theme option in the vibe modal
 */
export async function selectThemeOption(page: Page, theme: ThemeType): Promise<void> {
  console.log(`\n🎯 Selecting ${theme} theme...`);
  
  const themeOption = page.locator(`[data-pw="vibe-option-${theme}"]`);
  
  await expectVisible(page, `[data-pw="vibe-option-${theme}"]`);
  await themeOption.click();
  await page.waitForTimeout(300);
  console.log(`✅ Clicked ${theme} option`);
  
  // Click select vibe button
  await expectVisible(page, '[data-pw="select-vibe-button"]');
  const selectVibeBtn = page.locator('[data-pw="select-vibe-button"]');
  await selectVibeBtn.click();
  console.log('✅ Clicked select vibe button');
  
  // Wait for theme to apply
  await page.waitForTimeout(1500);
}

/**
 * Verifies Classy (V1) theme UI is active
 */
export async function verifyClassyThemeUI(page: Page): Promise<void> {
  console.log('\n🔍 Verifying Classy (V1) theme UI...');
  
  await expectVisible(page, '[data-pw="Total sales-main-container"]');
  console.log('✅ Classy UI confirmed - Total sales-main-container visible');
}

/**
 * Verifies Breezy (V2) theme UI is active
 */
export async function verifyBreezyThemeUI(page: Page): Promise<void> {
  console.log('\n🔍 Verifying Breezy (V2) theme UI...');
  
  await expectVisible(page, '[data-pw="v2-dandelion-wrapper"]');
  console.log('✅ Breezy UI confirmed - v2-dandelion-wrapper visible');
}

/**
 * Reopens settings after theme switch (handles V1/V2 navigation differences)
 */
export async function reopenSettingsAfterThemeSwitch(
  page: Page,
  currentTheme: ThemeType
): Promise<void> {
  console.log(`\n🔄 Reopening settings after ${currentTheme} theme switch...`);
  
  if (currentTheme === 'classy') {
    // V1 (Classy) flow: reload → sidebar toggle → user initials
    console.log('  Using V1 navigation flow...');
    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(1000);
    
    // Click sidebar toggle
    const sidebarToggle = page.locator('button[data-pw="v2-merchant-initial"]');
    await expectVisible(page, 'button[data-pw="v2-merchant-initial"]');
    await sidebarToggle.click();
    await page.waitForTimeout(1000);
    
    // Click user initials
    const userInitials = page.locator('[data-pw="sidebar-v2-footer"]');
    await expectVisible(page, '[data-pw="sidebar-v2-footer"]');
    await userInitials.click();
    await page.waitForTimeout(500);
    
    // Verify settings heading
    const hasHeading = await (page as any).evaluate(() =>
      Array.from(document.querySelectorAll('h1,h2,h3,h4,h5,h6')).some(e => (e.textContent || '').trim() === 'Settings')
    );
    if (!hasHeading) throw new Error('Settings heading not found after V1 reopen');
    console.log('✅ Settings reopened (V1 flow)');
    
  } else {
    // V2 (Breezy) flow: click v2-merchant-initial
    console.log('  Using V2 navigation flow...');
    const merchantInitial = page.locator('[data-pw="v2-merchant-initial"]');
    await expectVisible(page, '[data-pw="v2-merchant-initial"]');
    await merchantInitial.click();
    await page.waitForTimeout(500);
    
    // Verify settings testid — getByTestId not on iOS proxy; use locator
    await expectVisible(page, '[data-pw="settings"], [testid="settings"]');
    console.log('✅ Settings reopened (V2 flow)');
  }
}

/**
 * Complete theme validation flow: Classy → Breezy → Classy
 */
export async function validateThemeSwitching(page: Page): Promise<void> {
  console.log('\n' + '='.repeat(60));
  console.log('🎨 THEME SWITCHING VALIDATION');
  console.log('='.repeat(60));
  
  // Step 1: Open vibe modal
  await openVibeModal(page);
  
  // Step 2: Switch to Classy
  await selectThemeOption(page, 'classy');
  
  // Step 3: Verify Classy UI
  await verifyClassyThemeUI(page);
  
  // Step 4: Reopen settings for Breezy test
  await reopenSettingsAfterThemeSwitch(page, 'classy');
    
  // Open vibe modal again
  await openVibeModal(page);
  
  // Step 5: Switch to Breezy
  await selectThemeOption(page, 'breezy');
      
  // Step 6: Verify Breezy UI
  await verifyBreezyThemeUI(page);
      
  // Final step: Switch back to Classy
  console.log('\n🔄 Switching back to Classy theme...');
  await reopenSettingsAfterThemeSwitch(page, 'breezy');
  await openVibeModal(page);
  await selectThemeOption(page, 'classy');
  await verifyClassyThemeUI(page);
  console.log('✅ Successfully switched back to Classy');
  
  // Summary
  console.log('\n' + '='.repeat(60));
  console.log('📊 Theme Validation complete');
  console.log('='.repeat(60) + '\n');
}
