/**
 * Dashboard Actions Helper
 * 
 * Handles Chrome browser interactions with the merchant dashboard
 * for verifying actions created via the app.
 */

import { expect, type Browser, type BrowserContext, type Page, chromium } from '@playwright/test';
import type { 
  DashboardCredentials, 
  DashboardLoginState, 
  DashboardSection,
  VerificationCriteria 
} from '../types/actionVerification.types';
import { generateDashboardTOTP } from './totpHelper';
import { getDashboardUrl } from '../../config/app.config';

const DASHBOARD_URL = getDashboardUrl();
const MERCHANT_ID = process.env.TEST_JUSPAY_MERCHANT_ID || 'installbzplugin';

/**
 * Patterns that indicate an action was completed successfully without HITL
 */
const ACTION_SUCCESS_PATTERNS = [
  // Offer patterns
  /offer.*created/i,
  /offer.*activated/i,
  /offer.*paused/i,
  /offer.*deleted/i,
  /offer is now active/i,
  /offer is now paused/i,
  // Generic success patterns
  /successfully.*created/i,
  /successfully.*updated/i,
  /successfully.*paused/i,
  /successfully.*deleted/i,
  /successfully.*removed/i,
  /successfully.*added/i,
  /successfully.*configured/i,
  /successfully.*set up/i,
  /has been created/i,
  /has been activated/i,
  /has been paused/i,
  /has been deleted/i,
  /has been removed/i,
  /has been added/i,
  /has been configured/i,
  /has been set up/i,
  /done.*creating/i,
  /done.*updating/i,
  /done.*deleting/i,
  /done.*removing/i,
  // COD/Surcharge patterns
  /surcharge.*removed/i,
  /surcharge.*deleted/i,
  /surcharge.*created/i,
  /surcharge.*added/i,
  /surcharge.*updated/i,
  /cod.*removed/i,
  /cod.*deleted/i,
  /cod.*created/i,
  /cod.*added/i,
  /cod.*updated/i,
  /rules.*removed/i,
  /rules.*deleted/i,
  /removed successfully/i,
  /deleted successfully/i,
  /created successfully/i,
  /added successfully/i,
  /updated successfully/i,
  /i've deleted/i,
  /i've removed/i,
  /i've created/i,
  /i've added/i,
  /i've updated/i,
  /i have deleted/i,
  /i have removed/i,
  /i have created/i,
  /i have added/i,
  // Banner patterns
  /banner.*created/i,
  /banner.*added/i,
  /banner.*updated/i,
  /banner.*removed/i,
  /banner.*deleted/i,
];

/**
 * Analyze AI response to check if action was completed without HITL
 */
export function analyzeResponseForActionSuccess(responseText: string): {
  actionCompleted: boolean;
  matchedPattern: string | null;
} {
  const normalizedResponse = responseText.toLowerCase();
  
  for (const pattern of ACTION_SUCCESS_PATTERNS) {
    if (pattern.test(normalizedResponse)) {
      return {
        actionCompleted: true,
        matchedPattern: pattern.source,
      };
    }
  }
  
  return {
    actionCompleted: false,
    matchedPattern: null,
  };
}

// Updated selectors based on actual dashboard UI
const DASHBOARD_SELECTORS = {
  // Login page
  emailInput: 'input[name="username"]',
  passwordInput: 'input[name="password"]',
  loginButton: '.cta-buttons button[type="submit"], .button-container button[type="submit"]',
  totpInput: 'input[name="token"]',
  totpSubmit: '.cta-buttons button[type="submit"], .button-container button[type="submit"]',
  
  // Merchant selection flow
  sidebarAppToggle: '[data-pw="sidebar-app-toggle-button"]',
  userName: '[data-pw="user-name"]',
  sourceCount: '[data-pw="source-count"]',
  sourceNameJuspay: '[data-pw="source-name-Juspay"]',
  manageJuspayMerchant: '[data-pw="manage-juspay-merchant"]',
  merchantIdPrefix: '[data-pw="mid-', 
  
  // Close/Back buttons for merchant selection flow
  selectMerchantCross: '[data-pw="select-merchant-cross"]',  
  manageJuspayClose: '[data-pw="manage-juspay-close"]',      
  dataSourceBackButton: '[data-pw="data-source-back-button"]',
  settingsBackButton: '[data-pw="settings-back-button"]',
  
  // Dashboard navigation
  sidebarToggle: '[data-pw="sidebar-app-toggle-button"]',
  navDropdownTrigger: '[data-pw="nav-dropdown-trigger"]',
  offerTab: '[data-pw="offer-tab"]',
  aiTab: '[data-pw="ai-tab"]',
  shopConfigTab: '[data-pw="shop-configuration-tab"]',
  codConfigTab: '[data-pw="cod-configuration-tab"]',
  tokenAdvanceTab: '[data-pw="token-advance-tab"]',
  bannersSection: '[data-pw="banners-nav"], a[href*="banners"]',
  codSection: '[data-pw="cod-nav"], a[href*="cod"]',
  storeSettings: '[data-pw="store-settings-nav"], a[href*="settings"]',
  
  // Shop configuration page
  configToggle: '.switch input.input-checkbox',
  configJsonTree: '.jse-json-node',
  
  // COD configuration table
  codTable: '.inner-container table',
  codTableRow: 'tbody .grid-row',
  codTableCell: '.grid-cell',
  
  // Token advance configuration table
  tokenAdvanceTable: '[data-pw="configure-token-advance-rules"] .inner-container table',
  tokenAdvanceTableRow: '[data-pw="configure-token-advance-rules"] tbody .grid-row',
  tokenAdvanceTableCell: '[data-pw="configure-token-advance-rules"] .grid-cell',
  
  // Common elements
  loadingSpinner: '[data-pw="loading"], .loading, .spinner',
  errorMessage: '[data-pw="error"], .error-message',
};

export type DashboardContext = {
  browser: Browser;
  context: BrowserContext;
  page: Page;
};

/**
 * Launch Chrome browser for dashboard verification
 */
export async function launchDashboardBrowser(): Promise<DashboardContext> {
  console.log('   🌐 Launching Chrome for dashboard verification...');
  
  const browser = await chromium.launch({
    headless: false, // Need headed mode for manual TOTP entry
    slowMo: 100,
  });
  
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
  });
  
  const page = await context.newPage();
  
  console.log('   ✅ Chrome browser launched');
  return { browser, context, page };
}

/**
 * Navigate to dashboard and handle login
 * Note: TOTP requires manual entry from authenticator app
 */
export async function loginToDashboard(
  page: Page,
  credentials: DashboardCredentials
): Promise<DashboardLoginState> {
  console.log(`   🔐 Navigating to dashboard: ${DASHBOARD_URL}`);
  
  await page.goto(DASHBOARD_URL, { waitUntil: 'networkidle' });
  
  // Check if already logged in
  const isLoggedIn = await checkIfLoggedIn(page);
  if (isLoggedIn) {
    console.log('   ✅ Already logged in to dashboard');
    return { isLoggedIn: true, requiresTOTP: false };
  }
  
  // Enter email
  console.log('   📧 Entering email...');
  const emailInput = page.locator(DASHBOARD_SELECTORS.emailInput).first();
  await emailInput.waitFor({ state: 'visible', timeout: 10000 });
  await emailInput.fill(credentials.email);
  
  // Enter password
  console.log('   🔑 Entering password...');
  const passwordInput = page.locator(DASHBOARD_SELECTORS.passwordInput).first();
  await passwordInput.fill(credentials.password);
  
  // Click login
  const loginButton = page.locator(DASHBOARD_SELECTORS.loginButton).first();
  await loginButton.click();
  
  // Wait for either TOTP screen or dashboard
  await page.waitForTimeout(2000);
  
  const totpInput = page.locator(DASHBOARD_SELECTORS.totpInput).first();
  const requiresTOTP = await totpInput.isVisible().catch(() => false);
  
  if (requiresTOTP) {
    console.log('   🔐 TOTP required - generating code...');
    
    const totpResult = generateDashboardTOTP();
    
    if (totpResult.success && totpResult.code) {
      console.log('   ✅ TOTP code generated, entering...');
      await totpInput.fill(totpResult.code);
      
      // Click submit button
      const submitButton = page.locator(DASHBOARD_SELECTORS.totpSubmit).first();
      await submitButton.click();
      
      console.log('   ✅ TOTP submitted');
    } else {
      console.log(`   ❌ Failed to generate TOTP: ${totpResult.error}`);
      console.log('   📱 Please enter TOTP manually from your authenticator app');
      
      // Fall back to manual entry (wait up to 60 seconds)
      await page.waitForFunction(
        () => !document.querySelector('input[name="totp"], input[placeholder*="code"]'),
        { timeout: 60000 }
      ).catch(() => {
        console.log('   ⚠️ TOTP wait timeout - continuing...');
      });
    }
  }
  
  // Verify login success
  await page.waitForTimeout(2000);
  const loginSuccess = await checkIfLoggedIn(page);
  
  if (loginSuccess) {
    console.log('   ✅ Dashboard login successful');
    await selectMerchant(page, MERCHANT_ID);
  } else {
    console.log('   ❌ Dashboard login may have failed');
  }
  
  return { isLoggedIn: loginSuccess, requiresTOTP };
}

async function selectMerchant(page: Page, merchantId: string): Promise<void> {
  console.log(`   🏪 Selecting merchant: ${merchantId}`);
  
  try {
   
    console.log('   📱 Opening sidebar...');
    const sidebarToggle = page.locator(DASHBOARD_SELECTORS.sidebarAppToggle).first();
    await sidebarToggle.waitFor({ state: 'visible', timeout: 10000 });
    await sidebarToggle.click();
    await page.waitForTimeout(500);

    console.log('   👤 Clicking user name...');
    const userName = page.locator(DASHBOARD_SELECTORS.userName).first();
    await userName.waitFor({ state: 'visible', timeout: 5000 });
    await userName.click();
    await page.waitForTimeout(500);

    console.log('   📊 Clicking source count...');
    const sourceCount = page.locator(DASHBOARD_SELECTORS.sourceCount).first();
    await sourceCount.waitFor({ state: 'visible', timeout: 5000 });
    await sourceCount.click();
    await page.waitForTimeout(500);
    
   
    console.log('   🔗 Selecting Juspay source...');
    const sourceJuspay = page.locator(DASHBOARD_SELECTORS.sourceNameJuspay).first();
    await sourceJuspay.waitFor({ state: 'visible', timeout: 5000 });
    await sourceJuspay.click();
    await page.waitForTimeout(500);
    
   
    console.log('   ⚙️ Opening merchant management...');
    const manageButton = page.locator(DASHBOARD_SELECTORS.manageJuspayMerchant).first();
    await manageButton.waitFor({ state: 'visible', timeout: 5000 });
    await manageButton.click();
    await page.waitForTimeout(500);
    

    const selectMerchantCross = page.locator(DASHBOARD_SELECTORS.selectMerchantCross).first();
    const isMerchantAlreadySelected = await selectMerchantCross.isVisible().catch(() => false);
    
    if (isMerchantAlreadySelected) {
     
      console.log(`   ✅ Merchant ${merchantId} is already selected`);
     
      console.log('   ❌ Closing merchant selection panel...');
      await selectMerchantCross.click();
      await page.waitForTimeout(500);
      
   
      console.log('   ❌ Closing merchant management panel...');
      const manageJuspayClose = page.locator(DASHBOARD_SELECTORS.manageJuspayClose).first();
      await manageJuspayClose.waitFor({ state: 'visible', timeout: 5000 });
      await manageJuspayClose.click();
      await page.waitForTimeout(500);
    } else {
     
      console.log(`   🔍 Looking for merchant: ${merchantId}`);
      const merchantSelector = `[data-pw="mid-${merchantId}"]`;
      const merchantElement = page.locator(merchantSelector).first();
      
     
      try {
        await merchantElement.scrollIntoViewIfNeeded();
        await merchantElement.waitFor({ state: 'visible', timeout: 10000 });
        await merchantElement.click();
        console.log(`   ✅ Merchant ${merchantId} selected`);
      } catch {
       
        console.log('   🔄 Trying alternative merchant selection...');
        const merchantByText = page.locator(`text=${merchantId}`).first();
        await merchantByText.scrollIntoViewIfNeeded();
        await merchantByText.click();
        console.log(`   ✅ Merchant ${merchantId} selected (by text)`);
      }
      
      
      console.log('   ❌ Closing merchant management panel...');
      const manageJuspayClose = page.locator(DASHBOARD_SELECTORS.manageJuspayClose).first();
      await manageJuspayClose.waitFor({ state: 'visible', timeout: 5000 });
      await manageJuspayClose.click();
      await page.waitForTimeout(500);
    }
    
   
    console.log('   ⬅️ Going back from data source...');
    const dataSourceBack = page.locator(DASHBOARD_SELECTORS.dataSourceBackButton).first();
    await dataSourceBack.waitFor({ state: 'visible', timeout: 5000 });
    await dataSourceBack.click();
    await page.waitForTimeout(500);
    
   
    console.log('   ⬅️ Going back from settings...');
    const settingsBack = page.locator(DASHBOARD_SELECTORS.settingsBackButton).first();
    await settingsBack.waitFor({ state: 'visible', timeout: 5000 });
    await settingsBack.click();
    await page.waitForTimeout(500);
    
   
    console.log('   📱 Closing sidebar...');
    const sidebarToggleClose = page.locator(DASHBOARD_SELECTORS.sidebarAppToggle).first();
    await sidebarToggleClose.waitFor({ state: 'visible', timeout: 5000 });
    await sidebarToggleClose.click();
    await page.waitForTimeout(500);
    
    console.log('   ✅ Merchant selection complete');
    
  } catch (error) {
    console.log(`   ⚠️ Merchant selection failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    console.log('   📝 Continuing with current merchant context...');
  }
}

/**
 * Check if user is logged into dashboard
 */
async function checkIfLoggedIn(page: Page): Promise<boolean> {
  // Look for elements that only appear when logged in
  const loggedInIndicators = [
    '[data-pw="sidebar-app-toggle-button"]',  
    '[data-pw="user-name"]',                   
    '[data-pw="source-count"]',               
    '[data-pw="user-menu"]',
    '[data-pw="dashboard-nav"]',
    '.dashboard-container',
    'nav.main-nav',
  ];
  
  for (const selector of loggedInIndicators) {
    const element = page.locator(selector).first();
    const isVisible = await element.isVisible().catch(() => false);
    if (isVisible) return true;
  }
  
  return false;
}

/**
 * Navigate to a specific dashboard section
 */
export async function navigateToDashboardSection(
  page: Page,
  section: DashboardSection
): Promise<void> {
  console.log(`   📂 Navigating to dashboard section: ${section}`);
  
  // Step 1: Open the sidebar by clicking the toggle
  const sidebarToggle = page.locator(DASHBOARD_SELECTORS.sidebarToggle);
  await expect(sidebarToggle).toBeVisible({ timeout: 10000 });
  console.log('   🔄 Opening sidebar...');
  await sidebarToggle.click({ force: true });
  await page.waitForTimeout(1000);
  
  // Step 2: Click the nav dropdown trigger to expand menu
  const navDropdown = page.locator(DASHBOARD_SELECTORS.navDropdownTrigger);
  await expect(navDropdown).toBeVisible({ timeout: 10000 });
  console.log('   🔄 Expanding nav dropdown...');
  await navDropdown.click({ force: true });
  await page.waitForTimeout(500);
  
  const sectionSelectors: Record<DashboardSection, string> = {
    offers: DASHBOARD_SELECTORS.offerTab,
    banners: DASHBOARD_SELECTORS.bannersSection,
    cod_settings: DASHBOARD_SELECTORS.codSection,
    store_settings: DASHBOARD_SELECTORS.storeSettings,
    shop_configuration: DASHBOARD_SELECTORS.shopConfigTab,
    cod_configuration: DASHBOARD_SELECTORS.codConfigTab,
    token_advance: DASHBOARD_SELECTORS.tokenAdvanceTab,
  };
  
  const selector = sectionSelectors[section];
  const navElement = page.locator(selector).first();
  
  await expect(navElement).toBeVisible({ timeout: 10000 });
  await navElement.click();
  
  // Step 3: Close the sidebar after clicking the tab
  console.log('   🔄 Closing sidebar...');
  await sidebarToggle.click({ force: true });
  await page.waitForTimeout(500);
  
  // Wait for section to load
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1000);
  
  // For shop_configuration, enable the JSON view toggle
  if (section === 'shop_configuration') {
    console.log('   🔄 Enabling JSON config view...');
    const configToggle = page.locator(DASHBOARD_SELECTORS.configToggle).first();
    
    // Wait for toggle to be visible
    await configToggle.waitFor({ state: 'visible', timeout: 10000 }).catch(() => {
      console.log('   ⚠️ Config toggle not immediately visible, scrolling...');
    });
    
    // Scroll toggle into view
    await configToggle.scrollIntoViewIfNeeded().catch(() => {
      console.log('   ⚠️ Could not scroll toggle into view');
    });
    await page.waitForTimeout(500);
    
    const isChecked = await configToggle.isChecked().catch(() => false);
    if (!isChecked) {
      // Try clicking with different methods
      try {
        await configToggle.click({ force: true, timeout: 5000 });
      } catch {
        console.log('   ⚠️ Direct click failed, trying JavaScript click...');
        await configToggle.evaluate((el: HTMLInputElement) => el.click());
      }
      await page.waitForTimeout(1000);
    }
    console.log('   ✅ JSON config view enabled');
  }
  
  console.log(`   ✅ Navigated to ${section}`);
}

/**
 * Navigate to AI tab (to reset state between test cases)
 */
export async function navigateToAITab(page: Page): Promise<void> {
  console.log('   🔄 Navigating to AI tab...');
  
  // Step 1: Open the sidebar
  const sidebarToggle = page.locator(DASHBOARD_SELECTORS.sidebarToggle);
  await expect(sidebarToggle).toBeVisible({ timeout: 10000 });
  await sidebarToggle.click({ force: true });
  await page.waitForTimeout(1000);
  
  // Step 2: Click the nav dropdown trigger
  const navDropdown = page.locator(DASHBOARD_SELECTORS.navDropdownTrigger);
  await expect(navDropdown).toBeVisible({ timeout: 10000 });
  await navDropdown.click({ force: true });
  await page.waitForTimeout(500);
  
  // Step 3: Click AI tab
  const aiTab = page.locator(DASHBOARD_SELECTORS.aiTab);
  await expect(aiTab).toBeVisible({ timeout: 10000 });
  await aiTab.click();
  
  // Step 4: Close the sidebar
  await sidebarToggle.click({ force: true });
  await page.waitForTimeout(500);
  
  console.log('   ✅ Navigated to AI tab');
}

/**
 * Verify an action was created by checking the dashboard
 */
export async function verifyActionOnDashboard(
  page: Page,
  section: DashboardSection,
  criteria: VerificationCriteria
): Promise<{ verified: boolean; details: string }> {
  console.log(`   🔍 Verifying action in ${section}...`);
  
  // Navigate to the section
  await navigateToDashboardSection(page, section);
  
  // Wait for content to load
  await page.waitForTimeout(2000);
  
  let result: { verified: boolean; details: string };
  
  // For offers section, use specific offer verification
  if (section === 'offers') {
    result = await verifyOfferInList(page, criteria);
  } else if (section === 'shop_configuration' && criteria.configKey) {
    // For shop configuration, verify in JSON tree
    result = await verifyConfigInJsonTree(page, criteria);
  } else if (section === 'cod_configuration' && criteria.codCharge) {
    // For COD configuration, verify in table
    result = await verifyCodChargeInTable(page, criteria);
  } else if (section === 'token_advance' && criteria.tokenAdvanceRules) {
    // For token advance configuration, verify in table
    result = await verifyTokenAdvanceRulesInTable(page, criteria);
  } else {
    // Look for the element
    const element = page.locator(criteria.elementSelector).first();
    const elementExists = await element.isVisible().catch(() => false);
    
    if (criteria.shouldExist && !elementExists) {
      result = {
        verified: false,
        details: `Element not found: ${criteria.elementSelector}`,
      };
    } else if (!criteria.shouldExist && elementExists) {
      result = {
        verified: false,
        details: `Element should not exist but was found: ${criteria.elementSelector}`,
      };
    } else if (criteria.expectedText && elementExists) {
      // Check text content if specified
      const text = await element.textContent();
      if (!text?.includes(criteria.expectedText)) {
        result = {
          verified: false,
          details: `Text mismatch. Expected: "${criteria.expectedText}", Found: "${text}"`,
        };
      } else {
        result = {
          verified: true,
          details: 'Action verified successfully on dashboard',
        };
      }
    } else if (criteria.expectedValue && elementExists) {
      // Check value if specified
      const value = await element.inputValue().catch(() => null);
      if (value !== criteria.expectedValue) {
        result = {
          verified: false,
          details: `Value mismatch. Expected: "${criteria.expectedValue}", Found: "${value}"`,
        };
      } else {
        result = {
          verified: true,
          details: 'Action verified successfully on dashboard',
        };
      }
    } else {
      result = {
        verified: true,
        details: 'Action verified successfully on dashboard',
      };
    }
  }
  
  // Navigate back to AI tab after verification (to ensure fresh data on next verification)
  console.log('   🔄 Returning to AI tab for fresh state...');
  await navigateToAITab(page);
  
  if (result.verified) {
    console.log('   ✅ Verification passed');
  }
  
  return result;
}

/**
 * Verify an offer exists in the offer list
 */
async function verifyOfferInList(
  page: Page,
  criteria: VerificationCriteria
): Promise<{ verified: boolean; details: string }> {
  console.log('   🔍 Searching for offer in list...');
  
  // Find all offer rows
  const offerRows = page.locator('tr.grid-row.clickable');
  const rowCount = await offerRows.count();
  
  console.log(`   📋 Found ${rowCount} offers in list`);
  
  // If we expect the offer to NOT exist
  if (!criteria.shouldExist) {
    if (rowCount === 0) {
      console.log('   ✅ No offers in list - verification passed (expected not to exist)');
      return {
        verified: true,
        details: 'Offer not found in list (as expected)',
      };
    }
    
    // Search through all offers to make sure our offer is NOT there
    for (let i = 0; i < rowCount; i++) {
      const row = offerRows.nth(i);
      const primaryText = await row.locator('.txt-grid-primary').textContent().catch(() => '');
      const secondaryText = await row.locator('.txt-grid-secondary').textContent().catch(() => '');
      
      console.log(`   📝 Row ${i + 1}: ${primaryText} - ${secondaryText}`);
      
      const matchesExpected = 
        (primaryText && criteria.expectedText && primaryText.toLowerCase().includes(criteria.expectedText.toLowerCase())) ||
        (secondaryText && criteria.expectedText && secondaryText.toLowerCase().includes(criteria.expectedText.toLowerCase()));
      
      if (matchesExpected) {
        console.log(`   ❌ Found offer that should have been deleted: ${primaryText}`);
        return {
          verified: false,
          details: `Offer "${criteria.expectedText}" still exists but should have been deleted`,
        };
      }
    }
    
    console.log(`   ✅ Offer "${criteria.expectedText}" not found - deletion verified`);
    return {
      verified: true,
      details: `Offer "${criteria.expectedText}" successfully deleted (not found in list)`,
    };
  }
  
  // If we expect the offer to exist
  if (rowCount === 0) {
    return {
      verified: false,
      details: 'No offers found in the list',
    };
  }
  
  // Determine expected status (default to 'active' if not specified)
  const expectedStatus = criteria.expectedStatus || 'active';
  
  // Search for the offer with matching text
  for (let i = 0; i < rowCount; i++) {
    const row = offerRows.nth(i);
    
    // Get offer name from .txt-grid-primary or .txt-grid-secondary
    const primaryText = await row.locator('.txt-grid-primary').textContent().catch(() => '');
    const secondaryText = await row.locator('.txt-grid-secondary').textContent().catch(() => '');
    
    console.log(`   📝 Row ${i + 1}: ${primaryText} - ${secondaryText}`);
    
    // Check if this row matches our expected text
    const matchesExpected = 
      (primaryText && criteria.expectedText && primaryText.toLowerCase().includes(criteria.expectedText.toLowerCase())) ||
      (secondaryText && criteria.expectedText && secondaryText.toLowerCase().includes(criteria.expectedText.toLowerCase()));
    
    if (matchesExpected) {
      console.log(`   ✅ Found matching offer: ${primaryText}`);
      
      // Get status based on expected status type
      let statusText = '';
      
      if (expectedStatus === 'active') {
        const statusElement = row.locator('.container.success p, .global-tag-status-active p');
        statusText = await statusElement.textContent().catch(() => '');
      } else if (expectedStatus === 'paused') {
        const statusElement = row.locator('.container.warning p, .global-tag-status-paused p, .container p');
        statusText = await statusElement.first().textContent().catch(() => '');
      } else if (expectedStatus === 'expired') {
        const statusElement = row.locator('.container.failure p, .global-tag-status-expired p');
        statusText = await statusElement.textContent().catch(() => '');
      }
      
      // Also try generic status selector if specific one didn't work
      if (!statusText) {
        const genericStatus = row.locator('.global-tag-status-base p');
        statusText = await genericStatus.textContent().catch(() => '');
      }
      
      console.log(`   📊 Found status: "${statusText}", Expected: "${expectedStatus}"`);
      
      // Verify status matches expected
      if (!statusText.toLowerCase().includes(expectedStatus.toLowerCase())) {
        return {
          verified: false,
          details: `Offer found but status mismatch. Expected: "${expectedStatus}", Found: "${statusText}"`,
        };
      }
      console.log(`   ✅ Status verified: ${statusText}`);
      
      // Verify validity (expires info)
      const validityElement = row.locator('.container.failure p, .global-tag-validity-failure p');
      const validityText = await validityElement.textContent().catch(() => '');
      
      if (validityText) {
        console.log(`   ✅ Validity: ${validityText}`);
      }
      
      return {
        verified: true,
        details: `Offer verified: ${primaryText} - ${secondaryText}, Status: ${statusText}, Validity: ${validityText}`,
      };
    }
  }
  
  return {
    verified: false,
    details: `Offer with text "${criteria.expectedText}" not found in the list`,
  };
}

/**
 * Verify COD charge exists in the COD configuration table
 */
async function verifyCodChargeInTable(
  page: Page,
  criteria: VerificationCriteria
): Promise<{ verified: boolean; details: string }> {
  const codCharge = criteria.codCharge!;
  console.log(`   🔍 Searching for COD charge in table...`);
  console.log(`   📋 Looking for: Min=${codCharge.minOrderPrice || '-'}, Max=${codCharge.maxOrderPrice || '-'}, Type=${codCharge.rateType}, Amount=${codCharge.surchargeAmount}`);
  
  // Wait for table to load
  await page.waitForTimeout(1000);
  
  // Find all rows in the COD table
  const tableRows = page.locator(DASHBOARD_SELECTORS.codTableRow);
  const rowCount = await tableRows.count();
  
  console.log(`   📋 Found ${rowCount} COD charge rows`);
  
  // If we expect the charge to NOT exist (deleted)
  if (!criteria.shouldExist) {
    if (rowCount === 0) {
      return {
        verified: true,
        details: 'No COD charges found (as expected - deleted)',
      };
    }
    
    // Search through rows to ensure our charge is NOT there
    for (let i = 0; i < rowCount; i++) {
      const row = tableRows.nth(i);
      const cells = row.locator('td.grid-content .grid-cell');
      
      // Get cell values: [minPrice, maxPrice, rateType, surchargeAmount]
      const minPrice = await cells.nth(0).textContent().catch(() => '-');
      const maxPrice = await cells.nth(1).textContent().catch(() => '-');
      const rateType = await cells.nth(2).textContent().catch(() => '');
      const surchargeAmount = await cells.nth(3).textContent().catch(() => '-');
      
      console.log(`   📝 Row ${i + 1}: Min=${minPrice}, Max=${maxPrice}, Type=${rateType}, Amount=${surchargeAmount}`);
      
      // Check if this row matches what we're looking for
      const matchesMin = !codCharge.minOrderPrice || minPrice?.includes(codCharge.minOrderPrice);
      const matchesMax = !codCharge.maxOrderPrice || maxPrice?.includes(codCharge.maxOrderPrice);
      const matchesType = !codCharge.rateType || rateType?.includes(codCharge.rateType);
      const matchesAmount = !codCharge.surchargeAmount || surchargeAmount?.includes(codCharge.surchargeAmount);
      
      if (matchesMin && matchesMax && matchesType && matchesAmount) {
        return {
          verified: false,
          details: `COD charge still exists but should have been deleted: Min=${minPrice}, Max=${maxPrice}, Type=${rateType}, Amount=${surchargeAmount}`,
        };
      }
    }
    
    return {
      verified: true,
      details: 'COD charge not found (as expected - deleted)',
    };
  }
  
  // If we expect the charge to exist
  if (rowCount === 0) {
    return {
      verified: false,
      details: 'No COD charges found in the table',
    };
  }
  
  // Search for the matching COD charge
  for (let i = 0; i < rowCount; i++) {
    const row = tableRows.nth(i);
    const cells = row.locator('td.grid-content .grid-cell');
    
    // Get cell values: [minPrice, maxPrice, rateType, surchargeAmount]
    const minPrice = await cells.nth(0).textContent().catch(() => '-');
    const maxPrice = await cells.nth(1).textContent().catch(() => '-');
    const rateType = await cells.nth(2).textContent().catch(() => '');
    const surchargeAmount = await cells.nth(3).textContent().catch(() => '-');
    
    console.log(`   📝 Row ${i + 1}: Min=${minPrice}, Max=${maxPrice}, Type=${rateType}, Amount=${surchargeAmount}`);
    
    // Check if this row matches what we're looking for
    const matchesMin = !codCharge.minOrderPrice || minPrice?.includes(codCharge.minOrderPrice);
    const matchesMax = !codCharge.maxOrderPrice || maxPrice?.includes(codCharge.maxOrderPrice);
    const matchesType = !codCharge.rateType || rateType?.includes(codCharge.rateType);
    const matchesAmount = !codCharge.surchargeAmount || surchargeAmount?.includes(codCharge.surchargeAmount);
    
    if (matchesMin && matchesMax && matchesType && matchesAmount) {
      console.log(`   ✅ Found matching COD charge in row ${i + 1}`);
      return {
        verified: true,
        details: `COD charge verified: Min=${minPrice}, Max=${maxPrice}, Type=${rateType}, Amount=${surchargeAmount}`,
      };
    }
  }
  
  return {
    verified: false,
    details: `COD charge not found with criteria: Min=${codCharge.minOrderPrice || '-'}, Max=${codCharge.maxOrderPrice || '-'}, Type=${codCharge.rateType}, Amount=${codCharge.surchargeAmount}`,
  };
}

/**
 * Verify token advance rules exist in the table
 */
async function verifyTokenAdvanceRulesInTable(
  page: Page,
  criteria: VerificationCriteria
): Promise<{ verified: boolean; details: string }> {
  const rules = criteria.tokenAdvanceRules!;
  console.log(`   🔍 Searching for token advance rules in table...`);
  console.log(`   📋 Looking for: Min=${rules.minOrderPrice || '-'}, Max=${rules.maxOrderPrice || '-'}, Type=${rules.rateType}, Amount=${rules.partialAmount}`);
  
  // Wait for table to load
  await page.waitForTimeout(1000);
  
  // Find all rows in the token advance table
  const tableRows = page.locator(DASHBOARD_SELECTORS.tokenAdvanceTableRow);
  const rowCount = await tableRows.count();
  
  console.log(`   📋 Found ${rowCount} token advance rule rows`);
  
  // If we expect the rule to NOT exist (deleted)
  if (!criteria.shouldExist) {
    if (rowCount === 0) {
      return {
        verified: true,
        details: 'No token advance rules found (as expected - deleted)',
      };
    }
    
    // Search through rows to ensure our rule is NOT there
    for (let i = 0; i < rowCount; i++) {
      const row = tableRows.nth(i);
      const cells = row.locator('td.grid-content .grid-cell');
      
      // Get cell values: [minPrice, maxPrice, rateType, partialAmount]
      const minPrice = await cells.nth(0).textContent().catch(() => '-');
      const maxPrice = await cells.nth(1).textContent().catch(() => '-');
      const rateType = await cells.nth(2).textContent().catch(() => '');
      const partialAmount = await cells.nth(3).textContent().catch(() => '-');
      
      console.log(`   📝 Row ${i + 1}: Min=${minPrice}, Max=${maxPrice}, Type=${rateType}, Amount=${partialAmount}`);
      
      // Check if this row matches what we're looking for
      const matchesMin = !rules.minOrderPrice || minPrice?.includes(rules.minOrderPrice);
      const matchesMax = !rules.maxOrderPrice || maxPrice?.includes(rules.maxOrderPrice);
      const matchesType = !rules.rateType || rateType?.includes(rules.rateType);
      const matchesAmount = !rules.partialAmount || partialAmount?.includes(rules.partialAmount);
      
      if (matchesMin && matchesMax && matchesType && matchesAmount) {
        return {
          verified: false,
          details: `Token advance rule still exists but should have been deleted: Min=${minPrice}, Max=${maxPrice}, Type=${rateType}, Amount=${partialAmount}`,
        };
      }
    }
    
    return {
      verified: true,
      details: 'Token advance rule not found (as expected - deleted)',
    };
  }
  
  // If we expect the rule to exist
  if (rowCount === 0) {
    return {
      verified: false,
      details: 'No token advance rules found in the table',
    };
  }
  
  // Search for the matching token advance rule
  for (let i = 0; i < rowCount; i++) {
    const row = tableRows.nth(i);
    const cells = row.locator('td.grid-content .grid-cell');
    
    // Get cell values: [minPrice, maxPrice, rateType, partialAmount]
    const minPrice = await cells.nth(0).textContent().catch(() => '-');
    const maxPrice = await cells.nth(1).textContent().catch(() => '-');
    const rateType = await cells.nth(2).textContent().catch(() => '');
    const partialAmount = await cells.nth(3).textContent().catch(() => '-');
    
    console.log(`   📝 Row ${i + 1}: Min=${minPrice}, Max=${maxPrice}, Type=${rateType}, Amount=${partialAmount}`);
    
    // Check if this row matches what we're looking for
    const matchesMin = !rules.minOrderPrice || minPrice?.includes(rules.minOrderPrice);
    const matchesMax = !rules.maxOrderPrice || maxPrice?.includes(rules.maxOrderPrice);
    const matchesType = !rules.rateType || rateType?.includes(rules.rateType);
    const matchesAmount = !rules.partialAmount || partialAmount?.includes(rules.partialAmount);
    
    if (matchesMin && matchesMax && matchesType && matchesAmount) {
      console.log(`   ✅ Found matching token advance rule in row ${i + 1}`);
      return {
        verified: true,
        details: `Token advance rule verified: Min=${minPrice}, Max=${maxPrice}, Type=${rateType}, Amount=${partialAmount}`,
      };
    }
  }
  
  return {
    verified: false,
    details: `Token advance rule not found with criteria: Min=${rules.minOrderPrice || '-'}, Max=${rules.maxOrderPrice || '-'}, Type=${rules.rateType}, Amount=${rules.partialAmount}`,
  };
}

/**
 * Verify a config key exists in the JSON tree view
 */
async function verifyConfigInJsonTree(
  page: Page,
  criteria: VerificationCriteria
): Promise<{ verified: boolean; details: string }> {
  const configKey = criteria.configKey!;
  console.log(`   🔍 Searching for config key: ${configKey}`);
  
  // Look for the config key in the JSON tree
  // The key is displayed as data-path="%2F{configKey}" where %2F is encoded "/"
  const encodedPath = `%2F${configKey}`;
  const configNode = page.locator(`[data-path="${encodedPath}"]`).first();
  
  // Also try finding by the key text directly
  const keySelector = page.locator(`.jse-key:has-text("${configKey}")`).first();
  
  const configExists = await configNode.isVisible().catch(() => false) || 
                       await keySelector.isVisible().catch(() => false);
  
  console.log(`   📋 Config key "${configKey}" exists: ${configExists}`);
  
  // If we expect the config to NOT exist (deleted)
  if (!criteria.shouldExist) {
    if (!configExists) {
      return {
        verified: true,
        details: `Config key "${configKey}" not found (as expected - deleted)`,
      };
    } else {
      return {
        verified: false,
        details: `Config key "${configKey}" still exists but should have been deleted`,
      };
    }
  }
  
  // If we expect the config to exist
  if (!configExists) {
    return {
      verified: false,
      details: `Config key "${configKey}" not found in JSON configuration`,
    };
  }
  
  // If we need to verify the value text
  if (criteria.expectedText) {
    // Find the value element associated with this key
    // The value is in a sibling element with class jse-value
    const valueElement = page.locator(`[data-path="${encodedPath}"] .jse-value, [data-path="${encodedPath}"] + .jse-value`).first();
    
    // Also try the parent row's value
    const parentRow = page.locator(`[data-path="${encodedPath}"]`).first();
    const rowValue = parentRow.locator('.jse-value').first();
    
    let valueText = await valueElement.textContent().catch(() => null);
    if (!valueText) {
      valueText = await rowValue.textContent().catch(() => null);
    }
    
    // If still not found, try getting the whole row text
    if (!valueText) {
      const fullRowText = await parentRow.textContent().catch(() => '');
      // Extract value after the colon
      const colonIndex = fullRowText.indexOf(':');
      if (colonIndex !== -1) {
        valueText = fullRowText.substring(colonIndex + 1).trim();
      }
    }
    
    console.log(`   📝 Config value found: "${valueText}"`);
    
    if (!valueText) {
      return {
        verified: false,
        details: `Could not read value for config key "${configKey}"`,
      };
    }
    
    // Check if the expected text is contained in the value (case-insensitive)
    const normalizedValue = valueText.toLowerCase();
    const normalizedExpected = criteria.expectedText.toLowerCase();
    
    if (!normalizedValue.includes(normalizedExpected)) {
      return {
        verified: false,
        details: `Config value mismatch. Expected to contain: "${criteria.expectedText}", Found: "${valueText}"`,
      };
    }
    
    return {
      verified: true,
      details: `Config verified: ${configKey} = "${valueText}"`,
    };
  }
  
  return {
    verified: true,
    details: `Config key "${configKey}" found in JSON configuration`,
  };
}

/**
 * Take a screenshot for evidence
 */
export async function captureVerificationScreenshot(
  page: Page,
  testCaseId: string
): Promise<string> {
  const screenshotPath = `test-results/dashboard-verification-${testCaseId}-${Date.now()}.png`;
  await page.screenshot({ path: screenshotPath, fullPage: true });
  console.log(`   📸 Screenshot saved: ${screenshotPath}`);
  return screenshotPath;
}

/**
 * Close dashboard browser
 */
export async function closeDashboardBrowser(dashboardContext: DashboardContext): Promise<void> {
  console.log('   🔒 Closing dashboard browser...');
  await dashboardContext.page.close();
  await dashboardContext.context.close();
  await dashboardContext.browser.close();
  console.log('   ✅ Dashboard browser closed');
}
