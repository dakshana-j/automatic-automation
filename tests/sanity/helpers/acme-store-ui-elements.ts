/**
 * Acme Store UI Elements
 * Centralized UI selectors and validation helpers for Acme demo store
 */

import { Page, expect } from '@playwright/test';
import { expectVisible, expectText, expectTextInDOM } from './ios-safe-expect.js';

export type CardBreakdown = {
  label: string;
  hasValue: boolean;
  hasMetric: boolean;
};

export type AcmeCardConfig = {
  title: string;
  type: 'detailed' | 'simple';
  hasSubtitle: boolean;
  hasChart?: boolean;
  breakdowns?: CardBreakdown[];
};

export type AcmeInputElement = {
  testId: string;
  label: string;
};

// Card configurations - Updated for new UI
export const ACME_CARDS: AcmeCardConfig[] = [
  {
    title: 'Gross Sales',
    type: 'detailed',
    hasSubtitle: true,
    hasChart: true,
    breakdowns: [
      { label: 'ORDERS', hasValue: true, hasMetric: true },
      { label: 'AOV', hasValue: true, hasMetric: true }
    ]
  },
  {
    title: 'Conversion Rate',
    type: 'detailed',
    hasSubtitle: true,
    hasChart: false,
    breakdowns: [
      { label: 'SESSIONS', hasValue: true, hasMetric: true },
      { label: 'TIME', hasValue: true, hasMetric: true }
    ]
  },
  {
    title: 'Ads spend - Meta Ads',
    type: 'detailed',
    hasSubtitle: true,
    hasChart: true,
    breakdowns: [
      { label: 'ORDERS', hasValue: true, hasMetric: true },
      { label: 'AOV', hasValue: true, hasMetric: true },
      { label: 'ROAS', hasValue: true, hasMetric: true }
    ]
  },
  {
    title: 'Ads spend - Google Ads',
    type: 'detailed',
    hasSubtitle: true,
    hasChart: true,
    breakdowns: [
      { label: 'ORDERS', hasValue: true, hasMetric: true },
      { label: 'AOV', hasValue: true, hasMetric: true },
      { label: 'ROAS', hasValue: true, hasMetric: true }
    ]
  },
  {
    title: 'Total Users',
    type: 'detailed',
    hasSubtitle: true,
    hasChart: true,
    breakdowns: [
      { label: 'NEW USERS', hasValue: true, hasMetric: true },
      { label: 'BOUNCE RATE', hasValue: true, hasMetric: true }
    ]
  }
];

// Input elements configuration
export const ACME_INPUT_ELEMENTS: AcmeInputElement[] = [
  { testId: 'ask-follow-up-questions', label: 'Ask AI button' },
  { testId: 'upload-image', label: 'Upload image button' },
  { testId: 'use-microphone', label: 'Microphone button' },
  { testId: 'Interactive Voice', label: 'Interactive Voice button' }
];

// Chart legend config type for inline legends
export type ChartLegendConfig = {
  cardTitle: string;
  sources: string[];
};

// Chart legend sources for each card - New UI (February 2026)
export const ACME_CHART_LEGENDS: ChartLegendConfig[] = [
  {
    cardTitle: 'Gross Sales',
    sources: ['Online Store', 'Draft Orders', 'Point of Sale']
  },
  {
    cardTitle: 'Ads spend - Meta Ads',
    sources: ['Retargeting', 'Advantage+', 'Lookalike']
  },
  {
    cardTitle: 'Ads spend - Google Ads',
    sources: ['Search - Brand', 'Shopping', 'Search - Generic']
  },
  {
    cardTitle: 'Total Users',
    sources: ['Organic', 'Google', 'Facebook']
  }
];

/**
 * Validate warning container
 */
export async function validateWarningContainer(page: Page): Promise<boolean> {
    await expectVisible(page, '[data-pw="sample-data-text"]');
    await expectText(page, '[data-pw="sample-data-text-span"]', 'Showing sample data');
    console.log('✅ Warning container validated');
    return true;
}

/**
 * Validate detailed card with breakdowns
 */
export async function validateDetailedCard(
  page: Page,
  config: AcmeCardConfig
): Promise<boolean> {
  console.log(`\n  📊 Validating card: ${config.title}`);
  
  // Title
  await expectText(page, `[data-pw="card-title-${config.title}"]`, config.title);
  console.log(`✅ Title visible`);
  
  // Subtitle
  if (config.hasSubtitle) {
    await expectVisible(page, `[data-pw="${config.title}-subtitle"]`);
    console.log(`✅ Subtitle visible`);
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
      
      console.log(`✅ Breakdown: ${breakdown.label}`);
    }

    // Source chart (if applicable)
    if (config.hasChart) {
      const chartCount = await page.locator('[data-pw="source-chart"]').count();
      if (chartCount > 0) {
        console.log(`    ✅ Source chart present`);
      }
    }
  }
  
  return true;
}

/**
 * Validate simple card (single value)
 */
export async function validateSimpleCard(
  page: Page,
  config: AcmeCardConfig
): Promise<boolean> {
  console.log(`\n  📊 Validating simple card: ${config.title}`);
  
  // Title
  await expectText(page, `[data-pw="card-title-${config.title}"]`, config.title);
  console.log(`✅ Title visible`);
  
  // // Stats day
  // await expectVisible(page, `[data-pw="${config.title}-stats-day"]`);
  // console.log(`✅ Stats period visible`);
  
  // Value
  await expectVisible(page, `[data-pw="${config.title}-undefined-value"]`);
  console.log(`✅ Value visible`);
  
  // Metric
  await expectVisible(page, `[data-pw="${config.title}-undefined-metric"]`);
  console.log(`✅ Metric visible`);
  
  return true;
}

/**
 * Validate input elements
 */
export async function validateInputElements(page: Page): Promise<boolean> {
  console.log('\n  🎤 Validating input elements...');
  
  for (const element of ACME_INPUT_ELEMENTS) {
    await expectVisible(page, `[data-pw="${element.testId}"]`);
    console.log(`✅ ${element.label} visible`);
  }
  
  return true;
}

/**
 * Validate merchant and store values in demo mode
 */
export async function validateMerchantStoreValues(page: Page): Promise<boolean> {
  console.log('\n  🏪 Validating merchant name demo...');
  
  
  // Check store value - should be "demo"
  await expectVisible(page, `[data-pw="homepage-demo-badge"]`);
  console.log(`✅ homepage-demo-badge visible`);

  return true;
}

/**
 * Validate source chart legend items inline in cards
 */
export async function validateSourceChartLegends(page: Page): Promise<boolean> {
  console.log('\n  📊 Validating source chart legends...');
  
  for (const legend of ACME_CHART_LEGENDS) {
    console.log(`    📈 ${legend.cardTitle} chart legends:`);
    
    // Find the card container
    const cardContainer = page.locator(`[data-pw="${legend.cardTitle}-main-container"]`);
    const isCardVisible = await cardContainer.isVisible().catch(() => false);
    
    if (!isCardVisible) {
      throw new Error(`      ⚠️ Card not visible, skipping legend validation`);
    }
    
    // Validate each source in the legend
    for (const source of legend.sources) {
      // Legend sources are displayed as text within the card
      const isVisible = await (page as any).evaluate(
        ({ cardSel, src }: { cardSel: string; src: string }) => {
          const card = document.querySelector(cardSel) as HTMLElement | undefined;
          if (!card) return false;
          return Array.from(card.querySelectorAll('*')).some(
            e => ((e as HTMLElement).innerText || e.textContent || '').trim() === src
          );
        },
        { cardSel: `[data-pw="${legend.cardTitle}-main-container"]`, src: source },
      ) as boolean;
      
      if (isVisible) {
        console.log(`      ✅ ${source}`);
      } else {
        throw new Error(`      ⚠️ ${source} - not found`);
      }
    }
  }
  
  console.log('  ✅ Source chart legend validation complete');
  return true;
}
