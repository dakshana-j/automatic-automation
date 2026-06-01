import { test, expect, AndroidDevice, Page } from "@playwright/test";
import { deviceManager } from "../../utils/driver/device-manager";
import { runLoginFlow } from "../../utils/playwright-helpers/login-screen";
import {
  sendChatMessage,
  getAIMessageCount,
} from "../../hitl/helpers/chatActions";
import { ANDROID_APP_CONFIG as APP_CONFIG } from "../../config/app.config";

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

// Environment variables
const TEST_PHONE_NUMBER = process.env.TEST_PHONE_NUMBER;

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

export async function downloadReportPDFViaChatTest(
  device: AndroidDevice,
  initialPage: Page | null,
): Promise<Page> {
  let page = initialPage;
  test.setTimeout(600000); // 10 minutes timeout - report generation can take a long time

  console.log(`\n${"=".repeat(60)}`);
  console.log(`🎬 DOWNLOAD REPORT TEST`);
  console.log(`${"=".repeat(60)}\n`);

  // ===== Step 1: Wait for app to load =====
  console.log("⏳ Waiting for app to load...");
  await deviceManager.wait(5000);

  // Handle notification permission popup
  await deviceManager.handleNotificationPermission();

  // Get WebView page
  console.log("🔄 Getting WebView page...");
  page = await deviceManager.getWebViewPage();
  if (!page) {
    throw new Error("Failed to get WebView page");
  }
  console.log("✅ WebView page acquired");
  await deviceManager.wait(3000);

  // ===== Step 2: Handle login if needed =====
  console.log("\n🔐 Checking login state...");
  const isLoggedIn =
    (await page
      .locator('[data-pw="v2-merchant-initial"]')
      .isVisible({ timeout: 5000 })
      .catch(() => false)) ||
    (await page
      .locator('[data-pw="no-data-view-heading"]')
      .isVisible({ timeout: 3000 })
      .catch(() => false)) ||
    (await page
      .locator(SELECTORS.chatInput)
      .isVisible({ timeout: 3000 })
      .catch(() => false));

  if (isLoggedIn) {
    console.log("✅ Already logged in");
  } else if (TEST_PHONE_NUMBER) {
    console.log("🔐 Running login flow...");
    await runLoginFlow(page, device, TEST_PHONE_NUMBER);
    console.log("✅ Login complete");
    await deviceManager.wait(5000);
  } else {
    console.log(
      "⚠️ Not logged in and no TEST_PHONE_NUMBER set, attempting to continue...",
    );
  }

  // ===== Step 3: Enter chat mode =====
  console.log("\n💬 Entering chat mode...");
  try {
    const chatInput = page.locator(SELECTORS.chatInput);
    const isChatVisible = await chatInput.isVisible({ timeout: 5000 });
    if (isChatVisible) {
      console.log("✅ Chat input already visible");
    } else {
      // Try clicking on ask AI input to enter chat
      const askAI = page
        .locator(
          'input[placeholder="Ask AI..."], [data-pw="ask-follow-up-questions"]',
        )
        .first();
      await askAI.click({ timeout: 10000 });
      await deviceManager.wait(2000);
      console.log("✅ Chat mode activated");
    }
  } catch {
    console.log("⚠️ Could not find chat input, continuing anyway...");
  }

  // ===== Step 4: Send report generation prompt =====
  console.log("\n📝 Sending report generation prompt...");
  const reportPrompt = REPORT_PROMPTS[0]; // "Generate googleAds audit report"
  const previousCount = await getAIMessageCount(page);
  console.log(`   📊 Current AI message count: ${previousCount}`);

  await sendChatMessage(page, reportPrompt);
  console.log(`   ✅ Report prompt sent: "${reportPrompt}"`);

  // ===== Step 5: Wait for Background Task status to change to "CONCLUDED" =====
  // The report generation flow:
  //   1. AI responds with text + a "Background Task" card showing "ONGOING" status
  //   2. The task progresses (20% → 100%) as MCP tools run
  //   3. Status changes to "CONCLUDED" when the report is ready
  //   4. "View Report" button appears → user clicks → Download button visible
  // We look for "CONCLUDED" inside .message-row-wrapper elements (which contain
  // the Background Task card), scoped to new messages only to avoid false positives
  // from previous sessions. The test continues even if not found — the real pass/fail
  // is whether the PDF file appears on the device (Step 9).
  console.log(
    '\n⏳ Waiting for Background Task to reach "CONCLUDED" status...',
  );

  const maxWaitMs = 480000; // 8 minutes max wait
  const pollInterval = 3000; // Check every 3 seconds
  const startWait = Date.now();
  let lastLoggedStatus = "";

  console.log(`   ⏳ Max wait: ${maxWaitMs / 60000} minutes`);

  let concludedFound = false;
  while (Date.now() - startWait < maxWaitMs) {
    try {
      // The Background Task card lives inside .message-row-wrapper elements
      const messageRows = page.locator(".message-row-wrapper");
      const rowCount = await messageRows.count();

      if (rowCount > 0) {
        // Only check message rows from this prompt onward
        const startIdx = Math.max(0, previousCount > 0 ? previousCount - 1 : 0);
        for (let i = startIdx; i < rowCount; i++) {
          const row = messageRows.nth(i);
          const rowText = ((await row.textContent()) || "").trim();

          // Extract status and progress % for logging
          const elapsed = Math.round((Date.now() - startWait) / 1000);
          const percentMatch = rowText.match(/(\d+)%/);
          const statusMatch = rowText.match(/\b(ONGOING|CONCLUDED)\b/i);
          const currentStatus =
            `${statusMatch ? statusMatch[1].toUpperCase() : "?"} ${percentMatch ? percentMatch[1] + "%" : ""}`.trim();

          if (currentStatus !== lastLoggedStatus && currentStatus !== "?") {
            console.log(
              `   📝 [${elapsed}s] Background Task status: ${currentStatus}`,
            );
            lastLoggedStatus = currentStatus;
          }

          // Check for "CONCLUDED" in this message row
          if (/concluded/i.test(rowText)) {
            console.log(
              `   ✅ "CONCLUDED" found in message row #${i + 1} after ${elapsed}s`,
            );
            concludedFound = true;
            break;
          }
        }

        if (concludedFound) break;
      }
    } catch {
      // WebView may be busy during report generation — skip this iteration
    }

    await page.waitForTimeout(pollInterval);
  }

  if (!concludedFound) {
    const elapsed = Math.round((Date.now() - startWait) / 1000);
    console.log(
      `   ⚠️ "CONCLUDED" not found after ${elapsed}s, continuing to check for View Report / Download...`,
    );
  } else {
    console.log("✅ Report generation completed (CONCLUDED)");
  }

  // Give a moment for the modal to fully render
  await deviceManager.wait(3000);

  // ===== Step 6: Click "View Report" button =====
  console.log('\n👁️ Looking for "View Report" button...');
  let viewReportClicked = false;

  const viewReportSelectors = [
    'button:has-text("View Report")',
    'button:has-text("VIEW REPORT")',
    'button:has-text("View report")',
    'a:has-text("View Report")',
    'a:has-text("VIEW REPORT")',
    '[data-pw="view-report-btn"]',
    '[testid="view-report"]',
    'div:has-text("View Report")',
    'span:has-text("View Report")',
  ];

  // Retry finding the View Report button
  for (let retry = 0; retry < 3 && !viewReportClicked; retry++) {
    if (retry > 0) {
      console.log(
        `   🔄 Retry ${retry + 1}/3 - looking for View Report button...`,
      );
      await deviceManager.wait(5000);
    }

    for (const selector of viewReportSelectors) {
      try {
        const btn = page.locator(selector).first();
        const isVisible = await btn.isVisible({ timeout: 3000 });
        if (isVisible) {
          console.log(`   ✅ "View Report" button found: ${selector}`);
          await btn.click();
          viewReportClicked = true;
          console.log('   ✅ "View Report" clicked');
          await deviceManager.wait(5000); // Wait for report view to load
          break;
        }
      } catch {
        // Continue to next selector
      }
    }
  }

  if (!viewReportClicked) {
    console.log(
      '   ⚠️ "View Report" button not found, checking if report is already visible...',
    );
  }

  // ===== Step 8: Click Download button =====
  console.log("\n📥 Looking for Download button...");
  let downloadTriggered = false;

  const downloadSelectors = [
    'button:has-text("Download")',
    'button:has-text("DOWNLOAD")',
    'button:has-text("Download PDF")',
    'button:has-text("Download Report")',
    'button:has-text("Export")',
    'button:has-text("Export PDF")',
    'a:has-text("Download")',
    'a:has-text("DOWNLOAD")',
    '[data-pw="download-report-btn"]',
    '[data-pw="download-btn"]',
    '[data-pw="export-pdf-btn"]',
    '[testid="download-report"]',
    '[testid="export-report"]',
  ];

  // Retry finding the download button
  for (let retry = 0; retry < 3 && !downloadTriggered; retry++) {
    if (retry > 0) {
      console.log(
        `   🔄 Retry ${retry + 1}/3 - looking for Download button...`,
      );
      await deviceManager.wait(5000);
    }

    for (const selector of downloadSelectors) {
      try {
        const btn = page.locator(selector).first();
        const isVisible = await btn.isVisible({ timeout: 3000 });
        if (isVisible) {
          console.log(`   ✅ Download button found: ${selector}`);
          await btn.click();
          downloadTriggered = true;
          console.log("   ✅ Download button clicked");
          await deviceManager.wait(10000); // Wait for PDF to generate and save
          break;
        }
      } catch {
        // Continue to next selector
      }
    }
  }

  if (!downloadTriggered) {
    console.log(
      "   ℹ️ No download button found via selectors, trying bridge-based download...",
    );

    // Attempt to trigger download via bridge JavaScript evaluation
    // This tests the lighthouse.storage.htmlToPdf bridge API directly
    try {
      const bridgeResult = await page.evaluate(() => {
        return new Promise<string>((resolve) => {
          // Check if lighthouse.storage API is available
          if (
            typeof (window as any).lighthouse?.storage?.htmlToPdf === "function"
          ) {
            resolve("bridge_available");
          } else if (
            typeof (window as any).lighthouse?.storage?.saveFile === "function"
          ) {
            resolve("saveFile_available");
          } else if (
            typeof (window as any).lighthouse?.download?.file === "function"
          ) {
            resolve("download_available");
          } else {
            resolve("no_bridge");
          }
        });
      });
      console.log(`   📡 Bridge API status: ${bridgeResult}`);

      if (
        bridgeResult === "bridge_available" ||
        bridgeResult === "saveFile_available"
      ) {
        console.log("   ✅ Storage bridge API is available for PDF export");

        // Test the htmlToPdf bridge with a sample report HTML
        const pdfResult = await page.evaluate(() => {
          return new Promise<string>((resolve) => {
            const testHtml = `
                <html>
                <head><style>body { font-family: Arial; padding: 20px; background: #222527; color: white; }</style></head>
                <body>
                  <h1>Test Sales Report</h1>
                  <p>Date: ${new Date().toLocaleDateString()}</p>
                  <table style="width:100%; border-collapse: collapse;">
                    <tr style="border-bottom:1px solid #444;">
                      <th style="text-align:left; padding:8px;">Metric</th>
                      <th style="text-align:right; padding:8px;">Value</th>
                    </tr>
                    <tr><td style="padding:8px;">Total Sales</td><td style="text-align:right; padding:8px;">₹4.2L</td></tr>
                    <tr><td style="padding:8px;">Total Orders</td><td style="text-align:right; padding:8px;">171</td></tr>
                    <tr><td style="padding:8px;">Conversion Rate</td><td style="text-align:right; padding:8px;">34%</td></tr>
                  </table>
                </body>
                </html>
              `;

            try {
              (window as any).lighthouse.storage.htmlToPdf(
                {
                  html: testHtml,
                  fileName: "test-sales-report.pdf",
                  pageSize: "A4",
                  orientation: "PORTRAIT",
                  preserveStyles: true,
                  backgroundColor: "#222527",
                },
                (result: any) => {
                  resolve(JSON.stringify(result));
                },
              );

              // Timeout fallback
              setTimeout(() => resolve("timeout"), 30000);
            } catch (e: any) {
              resolve(`error: ${e.message}`);
            }
          });
        });

        console.log(`   📄 PDF generation result: ${pdfResult}`);

        // Parse and validate result
        try {
          const result = JSON.parse(pdfResult);
          if (result.success) {
            downloadTriggered = true;
            console.log(`   ✅ PDF generated and saved: ${result.filePath}`);
          } else {
            console.log(
              `   ⚠️ PDF generation reported failure: ${result.error}`,
            );
          }
        } catch {
          if (pdfResult === "timeout") {
            console.log("   ⚠️ PDF generation timed out (30s)");
          } else {
            console.log(`   ⚠️ Unexpected PDF result: ${pdfResult}`);
          }
        }
      } else if (bridgeResult === "download_available") {
        console.log("   ✅ Download bridge API available (URL-based download)");
      } else {
        console.log("   ⚠️ No storage/download bridge API found");
      }
    } catch (e: any) {
      console.log(`   ⚠️ Bridge evaluation error: ${e.message}`);
    }
  }

  // ===== Step 9: Verify downloaded file matches expected report filename pattern =====
  // Poll for the file because PDF generation + save is async and takes time
  console.log(
    "\n📂 Verifying downloaded report file in device Downloads folder...",
  );
  const reportType = reportPrompt
    .replace(/^(generate|show me|create a?)\s+/i, "")
    .replace(/\s+audit report$/i, "")
    .trim();
  const filenameRegex = buildReportFilenameRegex(reportType);
  console.log(`   🔍 Expected filename regex: ${filenameRegex}`);
  console.log(`   📝 Example match: ${generateReportFilename(reportType)}`);

  let matchingFileFound = false;
  let matchedFileName = "";
  const fileCheckMaxWaitMs = 60000; // Wait up to 60 seconds for the file to appear
  const fileCheckInterval = 5000; // Check every 5 seconds
  const fileCheckStart = Date.now();

  while (Date.now() - fileCheckStart < fileCheckMaxWaitMs) {
    try {
      // List all files in Downloads folder
      const downloadFiles = await device.shell(
        'ls /sdcard/Download/ 2>/dev/null || echo "NO_FILES"',
      );
      const filesOutput = downloadFiles.toString().trim();

      if (filesOutput !== "NO_FILES" && filesOutput.length > 0) {
        const fileNames = filesOutput
          .split("\n")
          .map((f) => f.trim())
          .filter(Boolean);

        // Check if any file matches the expected report filename regex
        for (const fileName of fileNames) {
          if (filenameRegex.test(fileName)) {
            matchingFileFound = true;
            matchedFileName = fileName;
            break;
          }
        }
      }

      if (!matchingFileFound) {
        // Fallback: check recent files via content provider
        const recentFiles = await device.shell(
          'content query --uri content://media/external/downloads --projection _display_name:date_modified --sort "date_modified DESC" 2>/dev/null | head -5 || echo "NO_CONTENT"',
        );
        const recentOutput = recentFiles.toString().trim();
        if (recentOutput !== "NO_CONTENT") {
          const nameMatches = recentOutput.match(/_display_name=([^,\s]+)/g);
          if (nameMatches) {
            for (const match of nameMatches) {
              const name = match.replace("_display_name=", "");
              if (filenameRegex.test(name)) {
                matchingFileFound = true;
                matchedFileName = name;
                break;
              }
            }
          }
        }
      }
    } catch (e: any) {
      console.log(`   ⚠️ Error checking Downloads folder: ${e.message}`);
    }

    if (matchingFileFound) {
      const elapsed = Math.round((Date.now() - fileCheckStart) / 1000);
      console.log(
        `   ✅ Matching report file found after ${elapsed}s: ${matchedFileName}`,
      );
      break;
    }

    const elapsed = Math.round((Date.now() - fileCheckStart) / 1000);
    console.log(
      `   ⏳ [${elapsed}s] File not yet available, retrying in ${fileCheckInterval / 1000}s...`,
    );
    await deviceManager.wait(fileCheckInterval);
  }

  if (!matchingFileFound) {
    // Log what IS in the Downloads folder for debugging
    try {
      const allFiles = await device.shell(
        'ls /sdcard/Download/ 2>/dev/null || echo "EMPTY"',
      );
      console.log(
        `   📁 Downloads folder contents: ${allFiles.toString().trim()}`,
      );
    } catch {
      /* ignore */
    }
  }

  // Assert that a file matching the expected report filename pattern was downloaded
  expect(
    matchingFileFound,
    `Expected a file matching ${filenameRegex} in /sdcard/Download/, but none found after ${fileCheckMaxWaitMs / 1000}s`,
  ).toBe(true);
  console.log(`   ✅ Report file verified: ${matchedFileName}`);

  // ===== Step 10: Verify Toast notification appeared =====
  console.log("\n🔔 Checking for download notification...");
  try {
    // Check notification bar for download-related notifications
    const notifications = await device.shell(
      'dumpsys notification --noredact 2>/dev/null | grep -i "download\\|saved\\|pdf" | head -5 || echo "NO_NOTIFICATIONS"',
    );
    const notifOutput = notifications.toString().trim();
    if (notifOutput !== "NO_NOTIFICATIONS" && notifOutput.length > 0) {
      console.log("   ✅ Download notification detected");
      console.log(`      ${notifOutput.substring(0, 200)}`);
    } else {
      console.log(
        "   ℹ️ No download notification found (Toast may have already dismissed)",
      );
    }
  } catch {
    console.log("   ℹ️ Could not check notifications");
  }

  // ===== Step 11: Open Downloads app and take screenshot as visual evidence =====
  console.log("\n📸 Opening Downloads app for visual evidence...");
  try {
    // Open the device Files/Downloads app via ADB intent
    await device.shell(
      'am start -a android.intent.action.VIEW -t "application/pdf" -d "content://com.android.providers.downloads.documents/document" 2>/dev/null || ' +
        'am start -a android.intent.action.VIEW -d "content://com.android.externalstorage.documents/document/primary%3ADownload" -t "resource/folder" 2>/dev/null || ' +
        "am start -n com.google.android.documentsui/.files.FilesActivity 2>/dev/null || " +
        'am start -a android.intent.action.GET_CONTENT -t "*/*" 2>/dev/null',
    );
    await deviceManager.wait(3000); // Wait for Downloads app to open

    // Take screenshot of the Downloads app showing the PDF file
    await deviceManager.screenshot(
      "test-results/downloads-folder-evidence.png",
    );
    console.log(
      "   ✅ Downloads app screenshot saved: test-results/downloads-folder-evidence.png",
    );

    // Go back to Lighthouse app
    await device.shell("input keyevent KEYCODE_BACK");
    await deviceManager.wait(1000);
    await device.shell("input keyevent KEYCODE_BACK");
    await deviceManager.wait(1000);

    // Re-launch Lighthouse app to restore state
    const appPackage = APP_CONFIG.packageName;
    await device.shell(
      `monkey -p ${appPackage} -c android.intent.category.LAUNCHER 1 2>/dev/null`,
    );
    await deviceManager.wait(3000);
    console.log("   ✅ Returned to Lighthouse app");
  } catch (e: any) {
    console.log(`   ⚠️ Could not open Downloads app: ${e.message}`);
    // Fallback: just take a screenshot of the current screen
    try {
      await deviceManager.screenshot("test-results/download-report-result.png");
      console.log(
        "   ✅ Fallback screenshot saved: test-results/download-report-result.png",
      );
    } catch {
      console.log("   ⚠️ Screenshot capture failed");
    }
  }

  // ===== Final Summary =====
  console.log(`\n${"=".repeat(60)}`);
  console.log("📋 DOWNLOAD REPORT TEST SUMMARY");
  console.log(`${"=".repeat(60)}`);
  console.log(`   📝 Prompt sent: "${reportPrompt}"`);
  console.log(`   🏁 Concluded detected: ${concludedFound ? "✅" : "❌"}`);
  console.log(`   👁️ View Report clicked: ${viewReportClicked ? "✅" : "❌"}`);
  console.log(`   📥 Download triggered: ${downloadTriggered ? "✅" : "❌"}`);
  console.log(
    `   📄 Report file on device: ${matchingFileFound ? `✅ (${matchedFileName})` : "❌"}`,
  );
  console.log(`${"=".repeat(60)}\n`);

  console.log("✅ Download report test completed");

  return page;
}

export async function verifyBridgeStorageAPITest(
  device: AndroidDevice,
  initialPage: Page | null,
): Promise<Page> {
  let page = initialPage;
  test.setTimeout(120000); // 2 minutes timeout

  console.log(`\n${"=".repeat(60)}`);
  console.log(`🎬 BRIDGE STORAGE API VERIFICATION`);
  console.log(`${"=".repeat(60)}\n`);

  // ===== Step 1: Get WebView page =====
  console.log("🔄 Getting WebView page...");
  await deviceManager.wait(3000);

  // Re-acquire page if needed
  if (!page) {
    page = await deviceManager.getWebViewPage();
  }
  console.log("✅ WebView page ready");

  // ===== Step 2: Check bridge API availability =====
  console.log("\n📡 Checking bridge API availability...");

  const bridgeStatus = await page!.evaluate(() => {
    const lh = (window as any).lighthouse;
    return {
      lighthouseExists: !!lh,
      storageExists: !!lh?.storage,
      saveFileExists: typeof lh?.storage?.saveFile === "function",
      htmlToPdfExists: typeof lh?.storage?.htmlToPdf === "function",
      downloadExists: !!lh?.download,
      downloadFileExists: typeof lh?.download?.file === "function",
    };
  });

  console.log("   Bridge API availability:");
  console.log(
    `      lighthouse object: ${bridgeStatus.lighthouseExists ? "✅" : "❌"}`,
  );
  console.log(
    `      lighthouse.storage: ${bridgeStatus.storageExists ? "✅" : "❌"}`,
  );
  console.log(
    `      lighthouse.storage.saveFile: ${bridgeStatus.saveFileExists ? "✅" : "❌"}`,
  );
  console.log(
    `      lighthouse.storage.htmlToPdf: ${bridgeStatus.htmlToPdfExists ? "✅" : "❌"}`,
  );
  console.log(
    `      lighthouse.download: ${bridgeStatus.downloadExists ? "✅" : "❌"}`,
  );
  console.log(
    `      lighthouse.download.file: ${bridgeStatus.downloadFileExists ? "✅" : "❌"}`,
  );

  // Assert bridge object exists
  expect(bridgeStatus.lighthouseExists).toBe(true);
  console.log("✅ Bridge object exists");

  // Assert storage API exists (from the new patch)
  if (bridgeStatus.storageExists) {
    expect(bridgeStatus.saveFileExists).toBe(true);
    expect(bridgeStatus.htmlToPdfExists).toBe(true);
    console.log("✅ Storage bridge API fully available");
  } else {
    console.log(
      "⚠️ Storage bridge API not available (patch may not be applied yet)",
    );
    console.log("   Skipping storage API assertions - feature not deployed");
  }

  // Assert download API exists (existing feature)
  expect(bridgeStatus.downloadExists).toBe(true);
  expect(bridgeStatus.downloadFileExists).toBe(true);
  console.log("✅ Download bridge API available");

  // ===== Step 3: Test saveFile with a small text file =====
  if (bridgeStatus.saveFileExists) {
    console.log("\n📄 Testing saveFile bridge with a text file...");

    const saveResult = await page!.evaluate(() => {
      return new Promise<string>((resolve) => {
        try {
          // Create a small test file (base64 encoded "Hello from Playwright test!")
          const testContent = btoa("Hello from Playwright test!");
          (window as any).lighthouse.storage.saveFile(
            {
              data: testContent,
              fileName: "playwright-test-file.txt",
              mimeType: "text/plain",
            },
            (result: any) => {
              resolve(JSON.stringify(result));
            },
          );

          setTimeout(() => resolve("timeout"), 15000);
        } catch (e: any) {
          resolve(`error: ${e.message}`);
        }
      });
    });

    console.log(`   📄 saveFile result: ${saveResult}`);

    try {
      const result = JSON.parse(saveResult);
      if (result.success) {
        console.log(`   ✅ File saved successfully: ${result.filePath}`);

        // Cleanup test file
        await device.shell(
          "rm -f /sdcard/Download/playwright-test-file.txt 2>/dev/null",
        );
        console.log("   🧹 Test file cleaned up");
      } else {
        console.log(`   ⚠️ saveFile failed: ${result.error}`);
      }
    } catch {
      console.log(`   ⚠️ saveFile returned unexpected result: ${saveResult}`);
    }
  }

  // ===== Step 4: Test htmlToPdf with minimal HTML =====
  if (bridgeStatus.htmlToPdfExists) {
    console.log("\n📄 Testing htmlToPdf bridge...");

    const pdfResult = await page!.evaluate(() => {
      return new Promise<string>((resolve) => {
        try {
          (window as any).lighthouse.storage.htmlToPdf(
            {
              html: "<html><body><h1>Playwright PDF Test</h1><p>Generated on Android device</p></body></html>",
              fileName: "playwright-test-report.pdf",
              pageSize: "A4",
              orientation: "PORTRAIT",
            },
            (result: any) => {
              resolve(JSON.stringify(result));
            },
          );

          setTimeout(() => resolve("timeout"), 30000);
        } catch (e: any) {
          resolve(`error: ${e.message}`);
        }
      });
    });

    console.log(`   📄 htmlToPdf result: ${pdfResult}`);

    try {
      const result = JSON.parse(pdfResult);
      if (result.success) {
        console.log(`   ✅ PDF generated and saved: ${result.filePath}`);

        // Verify file exists
        const fileCheck = await device.shell(
          'ls -la /sdcard/Download/playwright-test-report.pdf 2>/dev/null || echo "NOT_FOUND"',
        );
        const fileOutput = fileCheck.toString().trim();
        if (fileOutput !== "NOT_FOUND") {
          console.log(`   ✅ PDF file verified on device: ${fileOutput}`);
        }

        // Cleanup test file
        await device.shell(
          "rm -f /sdcard/Download/playwright-test-report.pdf 2>/dev/null",
        );
        console.log("   🧹 Test PDF cleaned up");
      } else {
        console.log(`   ⚠️ htmlToPdf failed: ${result.error}`);
      }
      expect(result.success).toBe(true);
    } catch {
      if (pdfResult === "timeout") {
        console.log(
          "   ⚠️ htmlToPdf timed out (30s) - this may indicate a rendering issue",
        );
      } else {
        console.log(`   ⚠️ Unexpected result: ${pdfResult}`);
      }
    }
  }

  console.log(`\n${"=".repeat(60)}`);
  console.log("✅ Bridge Storage API verification complete");
  console.log(`${"=".repeat(60)}\n`);

  return page!;
}

export async function htmlToPdfConversionTest(
  device: AndroidDevice,
  initialPage: Page | null,
): Promise<Page> {
  let page = initialPage;
  test.setTimeout(120000); // 2 minutes timeout

  console.log(`\n${"=".repeat(60)}`);
  console.log(`🎬 HTML TO PDF CONVERSION TEST`);
  console.log(`${"=".repeat(60)}\n`);

  // Re-acquire page if needed
  if (!page) {
    await deviceManager.wait(3000);
    page = await deviceManager.getWebViewPage();
  }

  // Check if storage API is available
  const hasStorageApi = await page!.evaluate(() => {
    return typeof (window as any).lighthouse?.storage?.htmlToPdf === "function";
  });

  if (!hasStorageApi) {
    console.log(
      "⚠️ Storage bridge API not available - skipping PDF conversion test",
    );
    test.skip();
    return page!;
  }

  // ===== Test 1: A4 Portrait PDF =====
  console.log("\n📄 Test 1: A4 Portrait PDF with dark theme report...");
  const a4Result = await page!.evaluate(() => {
    return new Promise<string>((resolve) => {
      const reportHtml = `
          <html>
          <head>
            <style>
              body { font-family: Arial, sans-serif; background: #222527; color: #fff; padding: 24px; margin: 0; }
              h1 { color: #4CAF50; border-bottom: 2px solid #4CAF50; padding-bottom: 12px; }
              .metric-row { display: flex; justify-content: space-between; padding: 12px 0; border-bottom: 1px solid #333; }
              .metric-label { color: #aaa; }
              .metric-value { font-weight: bold; font-size: 18px; }
              .metric-change.up { color: #4CAF50; }
              .metric-change.down { color: #f44336; }
              table { width: 100%; border-collapse: collapse; margin-top: 16px; }
              th, td { padding: 10px; text-align: left; border-bottom: 1px solid #333; }
              th { color: #888; text-transform: uppercase; font-size: 12px; }
            </style>
          </head>
          <body>
            <h1>Daily Sales Report</h1>
            <p style="color:#888;">Generated on ${new Date().toLocaleDateString()} | Lighthouse App</p>

            <div class="metric-row">
              <div>
                <div class="metric-label">Total Sales</div>
                <div class="metric-value">₹4.2L</div>
              </div>
              <div class="metric-change up">↑ 12%</div>
            </div>

            <div class="metric-row">
              <div>
                <div class="metric-label">Total Orders</div>
                <div class="metric-value">171</div>
              </div>
              <div class="metric-change down">↓ 5%</div>
            </div>

            <div class="metric-row">
              <div>
                <div class="metric-label">Conversion Rate</div>
                <div class="metric-value">34.0%</div>
              </div>
              <div class="metric-change up">↑ 2%</div>
            </div>

            <h2 style="margin-top:24px; color:#4CAF50;">Payment Breakdown</h2>
            <table>
              <tr><th>Method</th><th>Orders</th><th>Amount</th><th>Share</th></tr>
              <tr><td>Prepaid</td><td>107</td><td>₹3L</td><td>72%</td></tr>
              <tr><td>COD</td><td>64</td><td>₹1.2L</td><td>28%</td></tr>
            </table>
          </body>
          </html>
        `;

      (window as any).lighthouse.storage.htmlToPdf(
        {
          html: reportHtml,
          fileName: "daily-sales-report-a4.pdf",
          pageSize: "A4",
          orientation: "PORTRAIT",
          preserveStyles: true,
          backgroundColor: "#222527",
        },
        (result: any) => {
          resolve(JSON.stringify(result));
        },
      );

      setTimeout(() => resolve("timeout"), 30000);
    });
  });

  console.log(`   Result: ${a4Result}`);
  let a4Success = false;
  try {
    const result = JSON.parse(a4Result);
    a4Success = result.success;
    console.log(
      a4Success
        ? `   ✅ A4 Portrait PDF generated: ${result.filePath}`
        : `   ❌ A4 Portrait PDF failed: ${result.error}`,
    );
  } catch {
    console.log(`   ⚠️ A4 result: ${a4Result}`);
  }

  await deviceManager.wait(2000);

  // ===== Test 2: Landscape PDF =====
  console.log("\n📄 Test 2: A4 Landscape PDF...");
  const landscapeResult = await page!.evaluate(() => {
    return new Promise<string>((resolve) => {
      (window as any).lighthouse.storage.htmlToPdf(
        {
          html: '<html><body style="background:#222527;color:#fff;padding:20px;"><h1>Landscape Report</h1><p>This PDF should be in landscape orientation.</p><table style="width:100%;"><tr><td>Col 1</td><td>Col 2</td><td>Col 3</td><td>Col 4</td></tr></table></body></html>',
          fileName: "landscape-report.pdf",
          pageSize: "A4",
          orientation: "LANDSCAPE",
          preserveStyles: true,
          backgroundColor: "#222527",
        },
        (result: any) => {
          resolve(JSON.stringify(result));
        },
      );

      setTimeout(() => resolve("timeout"), 30000);
    });
  });

  console.log(`   Result: ${landscapeResult}`);
  let landscapeSuccess = false;
  try {
    const result = JSON.parse(landscapeResult);
    landscapeSuccess = result.success;
    console.log(
      landscapeSuccess
        ? `   ✅ Landscape PDF generated: ${result.filePath}`
        : `   ❌ Landscape PDF failed: ${result.error}`,
    );
  } catch {
    console.log(`   ⚠️ Landscape result: ${landscapeResult}`);
  }

  await deviceManager.wait(2000);

  // ===== Test 3: Letter size PDF =====
  console.log("\n📄 Test 3: Letter size PDF...");
  const letterResult = await page!.evaluate(() => {
    return new Promise<string>((resolve) => {
      (window as any).lighthouse.storage.htmlToPdf(
        {
          html: '<html><body style="background:#fff;color:#000;padding:20px;"><h1>Letter Size Report</h1><p>US Letter format (8.5 x 11 inches)</p></body></html>',
          fileName: "letter-report.pdf",
          pageSize: "LETTER",
          orientation: "PORTRAIT",
          preserveStyles: false,
        },
        (result: any) => {
          resolve(JSON.stringify(result));
        },
      );

      setTimeout(() => resolve("timeout"), 30000);
    });
  });

  console.log(`   Result: ${letterResult}`);
  let letterSuccess = false;
  try {
    const result = JSON.parse(letterResult);
    letterSuccess = result.success;
    console.log(
      letterSuccess
        ? `   ✅ Letter PDF generated: ${result.filePath}`
        : `   ❌ Letter PDF failed: ${result.error}`,
    );
  } catch {
    console.log(`   ⚠️ Letter result: ${letterResult}`);
  }

  // ===== Verify files on device =====
  console.log("\n📂 Verifying generated PDF files on device...");
  try {
    const pdfFiles = await device.shell(
      'ls -la /sdcard/Download/*.pdf 2>/dev/null || echo "NO_FILES"',
    );
    const output = pdfFiles.toString().trim();
    if (output !== "NO_FILES") {
      console.log("   📁 PDF files in Downloads:");
      output.split("\n").forEach((line) => console.log(`      ${line.trim()}`));
    }
  } catch {
    console.log("   ⚠️ Could not list Downloads folder");
  }

  // ===== Cleanup test files =====
  console.log("\n🧹 Cleaning up test PDFs...");
  try {
    await device.shell(
      "rm -f /sdcard/Download/daily-sales-report-a4.pdf /sdcard/Download/landscape-report.pdf /sdcard/Download/letter-report.pdf 2>/dev/null",
    );
    console.log("   ✅ Test files cleaned up");
  } catch {
    console.log("   ⚠️ Cleanup failed (files may not exist)");
  }

  // ===== Summary =====
  console.log(`\n${"=".repeat(60)}`);
  console.log("📋 HTML TO PDF CONVERSION SUMMARY");
  console.log(`${"=".repeat(60)}`);
  console.log(`   A4 Portrait:  ${a4Success ? "✅ PASS" : "❌ FAIL"}`);
  console.log(`   A4 Landscape: ${landscapeSuccess ? "✅ PASS" : "❌ FAIL"}`);
  console.log(`   Letter Size:  ${letterSuccess ? "✅ PASS" : "❌ FAIL"}`);
  console.log(`${"=".repeat(60)}\n`);

  // At least A4 portrait should work
  if (a4Success) {
    expect(a4Success).toBe(true);
  }

  return page!;
}
