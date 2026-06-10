import { Page } from '@playwright/test';
import { sendChatPrompt, waitForAIResponse } from './chat-validation-helpers';
import { validateChatResponse } from '../../utils/ai-chat-validation-helpers';

export const DATA_SOURCE_SANITY_PROMPTS = {
  shopify: [
    {
      prompt: "What are my top selling products this month?",
      expectedKeywords: ["product", "sales", "shopify", "revenue"],
      description: "Shopify - Top selling products"
    },
    {
      prompt: "How many orders did I receive today?",
      expectedKeywords: ["orders", "today", "shopify", "count"],
      description: "Shopify - Orders today"
    },
    {
      prompt: "What is my total shopify revenue this month?",
      expectedKeywords: ["revenue", "shopify", "month", "total"],
      description: "Shopify - Monthly revenue"
    }
  ],
  google: [
    {
      prompt: "How many people visited my website this month?",
      expectedKeywords: ["visitors", "website", "month", "traffic"],
      description: "Google Analytics - Monthly visitors"
    },
    {
      prompt: "Give me google ad account details",
      expectedKeywords: ["account", "google", "ads", "details"],
      description: "Google Ads - Account details"
    },
    {
      prompt: "What is my google roas",
      expectedKeywords: ["roas", "return", "spend", "google"],
      description: "Google Ads - ROAS query"
    }
  ],
  meta: [
    {
      prompt: "Which of my ad campaigns are performing best?",
      expectedKeywords: ["campaign", "performance", "metrics", "ads"],
      description: "Meta Ads - Best performing campaigns"
    },
    {
      prompt: "What is my meta roas",
      expectedKeywords: ["roas", "return", "spend", "meta"],
      description: "Meta Ads - ROAS query"
    },
    {
      prompt: "Give me meta ad account details",
      expectedKeywords: ["account", "meta", "ads", "details"],
      description: "Meta Ads - Account details"
    }
  ]
};

export async function runDataSourcePrompts(
  page: Page,
  prompts: { prompt: string; expectedKeywords: string[]; description: string }[],
  dataSourceLabel: string
) {
  for (const { prompt, expectedKeywords, description } of prompts) {
    console.log(`\n📍 ${dataSourceLabel} Prompt: ${description}`);
    console.log(`💬 [${dataSourceLabel}] Prompt: ${prompt}`);
    const responseIndex = await sendChatPrompt(page, prompt);
    await waitForAIResponse(page, 90000, responseIndex);
    await validateChatResponse(page, prompt, {
      evaluationCriteria: `answer the user's ${dataSourceLabel} business query accurately and concisely`,
      expectedKeywords,
      responseIndex,
    });
    try {
      await page.waitForTimeout(2000);
    } catch {
      console.log('⚠️ Page closed during inter-prompt wait — stopping prompts early');
      return;
    }
  }
}
