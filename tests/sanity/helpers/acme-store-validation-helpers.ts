/**
 * Acme Store Validation Helpers
 * Handles validation and toggling of Acme store demo mode UI
 * Demo mode toggle shows Acme store sample data when logged in
 */

import { Page, AndroidDevice } from '@playwright/test';
import {
  ACME_CARDS,
  validateWarningContainer,
  validateDetailedCard,
  validateSimpleCard,
  validateInputElements,
  validateMerchantStoreValues,
  validateSourceChartLegends
} from './acme-store-ui-elements';

/**
 * Toggle demo mode on/off (ONLY available when logged in)
 * When demo mode is enabled after login, it shows Acme store data
 * @param page - WebView Page
 * @param device - AndroidDevice
 * @param enable - true to enable, false to disable
 */
export async function toggleDemoMode(
  page: any,
  deviceOrEnable: any,
  enable?: boolean
): Promise<void> {
  // Support both (page, device, enable) and (page, enable) call signatures
  const enableDemo = typeof deviceOrEnable === 'boolean' ? deviceOrEnable : enable!;
  console.log(`\n🔀 ${enableDemo ? 'Enabling' : 'Disabling'} demo mode...`);
  console.log(`   Note: This toggle is only available when logged in`);
  console.log(`   When enabled: Shows Acme store sample data`);

  // Look for demo mode toggle - click the visible slider
  const demoToggleContainer = page.locator('[data-pw="demo-toggle"]');
  await demoToggleContainer.waitFor({ state: 'visible'});
  
  // Get the hidden checkbox to check current state via evaluate (isChecked() not on iOS proxy)
  const isChecked = await (page as any).evaluate(() => {
    const el = document.querySelector('[data-pw="demo-toggle"] input[type="checkbox"]') as HTMLInputElement | null;
    return el ? el.checked : false;
  });
  console.log(`   Current state: ${isChecked ? 'enabled' : 'disabled'}`);

  if ((enableDemo && !isChecked) || (!enableDemo && isChecked)) {
    // Click the visible slider via evaluate — chained .locator() not on iOS proxy
    await (page as any).evaluate(() => {
      const slider = document.querySelector('[data-pw="demo-toggle"] .slider') as HTMLElement | null;
      slider?.click();
    });
    await page.waitForTimeout(2000);
    console.log(`✅ Demo mode ${enableDemo ? 'enabled' : 'disabled'}`);
    
    if (enableDemo) {
      console.log(`   → Now showing Acme store data (use validateAcmeStoreDashboardCards)`);
    } else {
      console.log(`   → Now showing real merchant data (use validateBreezeDashboardCards)`);
    }
  } else {
    console.log(`ℹ️ Demo mode already ${enableDemo ? 'enabled' : 'disabled'}`);
  }
}

/**
 * Comprehensive Acme store dashboard validation
 * Validates all cards and UI elements with detailed testid checks
 */
export async function validateAcmeStoreDashboardCards(page: any): Promise<void> {
  console.log('\n🏪 ACME STORE DASHBOARD VALIDATION');
  console.log('='.repeat(50));
  
  let passedValidations = 0;
  let totalValidations = 0;

  // 1. Validate warning container
  totalValidations++;
  if (await validateWarningContainer(page)) {
    passedValidations++;
  }

  // 2. Validate all cards
  for (const cardConfig of ACME_CARDS) {
    totalValidations++;
    
    if (cardConfig.type === 'detailed') {
      if (await validateDetailedCard(page, cardConfig)) {
        passedValidations++;
      }
    } else {
      if (await validateSimpleCard(page, cardConfig)) {
        passedValidations++;
      }
    }
  }

  // 3. Validate input elements
  totalValidations++;
  if (await validateInputElements(page)) {
    passedValidations++;
  }

  // 4. Validate merchant and store values
  totalValidations++;
  if (await validateMerchantStoreValues(page)) {
    passedValidations++;
  }

  // 5. Validate source chart legends
  totalValidations++;
  if (await validateSourceChartLegends(page)) {
    passedValidations++;
  }

  // Summary
  console.log('\n' + '='.repeat(50));
  console.log(`📊 Validation Summary: ${passedValidations}/${totalValidations} passed`);
  console.log('='.repeat(50));

  if (passedValidations < totalValidations) {
    console.log(`⚠️  ${totalValidations - passedValidations} validation(s) failed`);
  } else {
    console.log('✅ All Acme store validations passed!');
  }
}

/**
 * Backward compatibility - simple validation
 * Use validateAcmeStoreDashboardCards for comprehensive validation
 */
export async function validateAcmeStoreUI(page: any): Promise<void> {
  await validateAcmeStoreDashboardCards(page);
}
