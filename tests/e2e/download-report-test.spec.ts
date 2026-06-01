/**
 * Download Report Test - Playwright Android
 *
 * Tests the report PDF export/download functionality on Android.
 * This test verifies that a user can request a report via chat,
 * the AI generates a report, and the PDF download is triggered
 * and saved successfully to the device Downloads folder.
 *
 * Flow:
 * 1. Login to app (or detect existing session)
 * 2. Enter chat mode
 * 3. Send a report generation prompt
 * 4. Wait for AI response with report content
 * 5. Verify download/export button appears in the response
 * 6. Trigger the download and verify PDF is saved to Downloads
 * 7. Verify the file exists on device via adb shell
 */

import { test, expect, Page } from "@playwright/test";
import {
  deviceManager,
  getCurrentAppInfo,
  isFreshInstallEnabled,
} from "../utils/driver/device-manager";
import { runLoginFlow } from "../utils/playwright-helpers/login-screen";
import {
  sendChatMessage,
  getAIMessageCount,
} from "../hitl/helpers/chatActions";
import { APP_CONFIG } from "../config/app.config";
import {
  downloadReportPDFViaChatTest,
  htmlToPdfConversionTest,
  verifyBridgeStorageAPITest,
} from "./helpers/download-report-test-helper";

// Constants
const REPORT_PROMPTS = [
  "Generate googleAds audit report",
  "Generate Google Ads audit report",
  "Show me Google Ads audit report",
  "Create a Google Ads audit report",
];

// Selectors
const SELECTORS = {
  chatInput: '[data-pw="ask-follow-up-questions"]',
  sendButton: '[data-pw="send-text"]',
  aiMessage: '[data-pw="ai-chat-message-assistant"]',
  followUpInput: '[data-pw="ask-follow-up-questions"]',
  // Report/Download related selectors
  downloadButton:
    '[data-pw="download-report-btn"], [testid="download-report"], button:has-text("Download"), button:has-text("Export"), [data-pw="export-pdf-btn"]',
  reportComponent:
    '[data-pw="generative-component-report"], [data-pw="report-card"], [testid="report-component"]',
  singleStatCard: '[data-pw="generative-component-single-stat-card"]',
  chartComponent:
    '[data-pw="generative-component-line-chart"], [data-pw="generative-component-bar-chart"]',
};

/**
 * Generates the expected report filename (without extension).
 * This mirrors the app's report naming convention.
 */
export function generateReportFilename(
  reportType: string,
  accountName?: string,
): string {
  const date = new Date().toISOString().split("T")[0]; // YYYY-MM-DD format
  const sanitizedAccountName = accountName
    ? `-${accountName.replace(/[^a-zA-Z0-9]/g, "_").substring(0, 30)}`
    : "";
  // Split camelCase before lowercasing (e.g., "googleAds" → "google-ads")
  const sanitizedReportType = reportType
    .replace(/([a-z])([A-Z])/g, "$1-$2")
    .replace(/\s+/g, "-")
    .toLowerCase();

  return `${sanitizedReportType}-audit-report${sanitizedAccountName}-${date}`;
}

/**
 * Builds a regex that matches filenames produced by generateReportFilename.
 * Pattern: {reportType}-audit-report[-{accountName}]-YYYY-MM-DD.pdf
 */
function buildReportFilenameRegex(reportType: string): RegExp {
  // Split camelCase before lowercasing (e.g., "googleAds" → "google-ads")
  const sanitizedReportType = reportType
    .replace(/([a-z])([A-Z])/g, "$1-$2")
    .replace(/\s+/g, "-")
    .toLowerCase();
  // Escape any regex-special chars in the report type
  const escaped = sanitizedReportType.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(
    `^${escaped}-audit-report(-[a-zA-Z0-9_]{1,30})?-\\d{4}-\\d{2}-\\d{2}\\.pdf$`,
  );
}

// Environment variables
const TEST_PHONE_NUMBER = process.env.TEST_PHONE_NUMBER;

test.describe("Download Report Tests", () => {
  let device: any;
  let page: Page;
  const appInfo = getCurrentAppInfo();

  test.beforeAll(async () => {
    console.log(`\n${"=".repeat(60)}`);
    console.log(`🚀 Starting Download Report Test`);
    console.log(`📱 App: ${appInfo.name}`);
    console.log(`🔄 Fresh Install: ${isFreshInstallEnabled()}`);
    console.log(`${"=".repeat(60)}\n`);

    device = await deviceManager.connect();
    await deviceManager.launchApp(isFreshInstallEnabled(),
    );
  });

  test.afterAll(async () => {
    await deviceManager.close();
    console.log("✅ Test cleanup complete");
  });

  test("Download report PDF via chat on Android", async () => {
    await downloadReportPDFViaChatTest(device, page);
  });

  test("Verify bridge storage API availability on Android", async () => {
    await verifyBridgeStorageAPITest(device, page);
  });

  test("HTML to PDF conversion with report styling on Android", async () => {
    await htmlToPdfConversionTest(device, page);
  });
});
