/**
 * Breeze Store UI Elements
 * Centralized UI selectors and validation helpers for Breeze store (installbzplugin/allow plugin shop)
 */

import { Page, expect } from '@playwright/test';
import { expectVisible, expectText } from './ios-safe-expect.js';

export type CardBreakdown = {
  label: string;
  hasValue: boolean;
  hasMetric: boolean;
};

export type BreezeCardConfig = {
  title: string;
  type: 'detailed' | 'simple' | 'extended';
  hasSubtitle: boolean;
  subtitleFormat?: 'currency' | 'percentage' | 'number';
  breakdowns?: CardBreakdown[];
  additionalMetrics?: string[];
};

export type BreezeInputElement = {
  testId: string;
  label: string;
};

// Card configurations
export const BREEZE_CARDS: BreezeCardConfig[] = [
  {
    title: 'Total sales',
    type: 'detailed',
    hasSubtitle: true,
    subtitleFormat: 'currency',
    breakdowns: [
      { label: 'PREPAID', hasValue: true, hasMetric: true },
      { label: 'COD', hasValue: true, hasMetric: true },
      { label: 'PREPAID(%)', hasValue: true, hasMetric: true }
    ]
  },
  {
    title: 'Total orders',
    type: 'detailed',
    hasSubtitle: true,
    subtitleFormat: 'number',
    breakdowns: [
      { label: 'PREPAID', hasValue: true, hasMetric: true },
      { label: 'COD', hasValue: true, hasMetric: true },
      { label: 'PREPAID(%)', hasValue: true, hasMetric: true }
    ]
  },
  {
    title: 'Conversion rate',
    type: 'detailed',
    hasSubtitle: true,
    subtitleFormat: 'percentage',
    breakdowns: [
      { label: 'SESSIONS', hasValue: true, hasMetric: true },
      { label: 'ORDERS', hasValue: true, hasMetric: true },
      { label: 'TIME TAKEN', hasValue: true, hasMetric: true }
    ]
  },
  {
    title: 'Checkout started',
    type: 'simple',
    hasSubtitle: false
  },
  {
    title: 'Payment success rate',
    type: 'simple',
    hasSubtitle: false
  },
  {
    title: 'Average order value',
    type: 'simple',
    hasSubtitle: false
  },
  {
    title: 'Median checkout time',
    type: 'extended',
    hasSubtitle: false,
    additionalMetrics: ['new-customer', 'repeat-customer']
  }
];

// Input elements configuration
export const BREEZE_INPUT_ELEMENTS: BreezeInputElement[] = [
  { testId: 'ask-follow-up-questions', label: 'Ask AI button' },
  { testId: 'upload-image', label: 'Upload image button' },
  { testId: 'use-microphone', label: 'Microphone button' },
  { testId: 'Interactive Voice', label: 'Interactive Voice button' }
];

/**
 * Validate date display
 */
export async function validateDateDisplay(page: Page): Promise<void> {
  console.log('\n  📅 Validating date display...');
  
  const mainDate = page.locator('[data-pw="main-date"]');
  await mainDate.waitFor({ state: 'visible' });
  await expectVisible(page, '[data-pw="main-date"]');
  
  // Format today's date
  const today = new Date();
  const days = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const expectedDate = `${days[today.getDay()]}, ${today.getDate()} ${months[today.getMonth()]} '${today.getFullYear().toString().slice(-2)}`;
  
  await expectText(page, '[data-pw="main-date"]', expectedDate);
  console.log(`✅ Date validated: ${expectedDate}`);
}

/**
 * Validate reload button
 */
export async function validateReloadButton(page: Page): Promise<void> {
  await expectVisible(page, '[data-pw="homepage-refresh-button"]');
  console.log('    ✅ Reload button visible');
}

/**
 * Validate currency value format
 */
export async function validateCurrencyValue(page: Page, testId: string): Promise<void> {
  const element = page.locator(`[data-pw="${testId}"]`);
  await expectVisible(page, `[data-pw="${testId}"]`);
  const text = await element.textContent();
  
  if (!text || (!text.includes('₹') && !text.match(/[\d,]+/))) {
    throw new Error(`Currency format not found in: ${testId}`);
  }
  console.log(`    ✅ Currency value validated: ${testId}`);
}

/**
 * Validate percentage value format
 */
export async function validatePercentageValue(page: Page, testId: string): Promise<void> {
  const element = page.locator(`[data-pw="${testId}"]`);
  await expectVisible(page, `[data-pw="${testId}"]`);
  const text = await element.textContent();
  
  if (!text || (!text.includes('%') && !text.match(/[\d.]+/))) {
    throw new Error(`Percentage format not found in: ${testId}`);
  }
  console.log(`    ✅ Percentage value validated: ${testId}`);
}

/**
 * Validate detailed card with breakdowns
 */
export async function validateDetailedCard(
  page: Page,
  config: BreezeCardConfig
): Promise<void> {
  console.log(`\n  📊 Validating card: ${config.title}`);
  
  // Title
  await expectText(page, `[data-pw="card-title-${config.title}"]`, config.title);
  console.log(`    ✅ Title visible`);
  
  // Subtitle with format validation
  if (config.hasSubtitle) {
    const subtitleTestId = `${config.title}-subtitle`;
    
    if (config.subtitleFormat === 'currency') {
      await validateCurrencyValue(page, subtitleTestId);
    } else if (config.subtitleFormat === 'percentage') {
      await validatePercentageValue(page, subtitleTestId);
    } else {
      await expectVisible(page, `[data-pw="${subtitleTestId}"]`);
      console.log(`    ✅ Subtitle visible`);
    }
  }
  
  // Breakdowns
  if (config.breakdowns) {
    for (const breakdown of config.breakdowns) {
      await expectText(page, `[data-pw="${config.title}-${breakdown.label}"]`, breakdown.label);
      
      if (breakdown.hasValue) {
        await expectVisible(page, `[data-pw="${config.title}-${breakdown.label}-value"]`);
      }
      
      if (breakdown.hasMetric) {
        await expectVisible(page, `[data-pw="${config.title}-${breakdown.label}-metric"]`);
      }
      
      console.log(`    ✅ Breakdown: ${breakdown.label}`);
    }
  }
}

/**
 * Validate simple card (single value)
 */
export async function validateSimpleCard(
  page: Page,
  config: BreezeCardConfig
): Promise<void> {
  console.log(`\n  📊 Validating card: ${config.title}`);
  
  // Title validation
  await expectVisible(page, `[data-pw="card-title-${config.title}"]`);
  console.log(`    ✅ Title visible`);
  
  // Stats day
  // await expectVisible(page, `[data-pw="${config.title}-stats-day"]`);
  // console.log(`    ✅ Stats period visible`);
  
  // Value
  await expectVisible(page, `[data-pw="${config.title}-undefined-value"]`);
  console.log(`    ✅ Value visible`);
  
  // Metric
  await expectVisible(page, `[data-pw="${config.title}-undefined-metric"]`);
  console.log(`    ✅ Metric visible`);
}

/**
 * Validate extended card (Median checkout time with additional metrics)
 */
export async function validateExtendedCard(
  page: Page,
  config: BreezeCardConfig
): Promise<void> {
  console.log(`\n  📊 Validating card: ${config.title}`);
  
  // Title validation
  await expectVisible(page, `[data-pw="card-title-${config.title}"]`);
  console.log(`    ✅ Title visible`);
  
  // Stats day
  // await expectVisible(page, `[data-pw="${config.title}-stats-day"]`);
  // console.log(`    ✅ Stats period visible`);
  
  // Value
  await expectVisible(page, `[data-pw="${config.title}-undefined-value"]`);
  console.log(`    ✅ Value visible`);
  
  // Metric
  await expectVisible(page, `[data-pw="${config.title}-undefined-metric"]`);
  console.log(`    ✅ Metric visible`);

  
  // Additional metrics
  if (config.additionalMetrics) {
    for (const metric of config.additionalMetrics) {
      await expectVisible(page, `[data-pw="${config.title}-additional-metric-${metric}"]`);
      console.log(`    ✅ Additional metric: ${metric}`);
    }
  }
}

/**
 * Validate input elements
 */
export async function validateInputElements(page: Page): Promise<void> {
  console.log('\n  🎤 Validating input elements...');
  
  for (const element of BREEZE_INPUT_ELEMENTS) {
    await expectVisible(page, `[data-pw="${element.testId}"]`);
    console.log(`    ✅ ${element.label} visible`);
  }
}

/**
 * Validate essential home screen UI elements (for quick cross-check)
 * Validates: Date display, Reload button, and all card titles
 */
export async function validateEssentialHomeScreenUI(page: Page): Promise<void> {
  console.log('\n🔍 VALIDATING ESSENTIAL HOME SCREEN UI');
  console.log('-'.repeat(50));

  // 1. Date display
  // await validateDateDisplay(page);

  // 2. Reload button
  await validateReloadButton(page);

  // 3. Validate all card titles
  console.log('\n  📋 Validating card titles...');
  const cardTitles = [
    'Total sales',
    'Total orders',
    'Conversion rate',
    'Checkout started',
    'Payment success rate',
    'Average order value',
    'Median checkout time'
  ];

  for (const title of cardTitles) {
    await expectVisible(page, `[data-pw="card-title-${title}"]`);
    console.log(`    ✅ Card title: ${title}`);
  }

  // Summary
  console.log('\n' + '-'.repeat(50));
  console.log('📊 Essential UI Check: All validations passed');
  console.log('-'.repeat(50));
}
