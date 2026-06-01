/**
 * Bridge File Operations Test - Playwright Android
 *
 * Tests async bridge methods for file operations:
 * - nativeDownloadBase64File: Downloads base64-encoded files to Downloads folder
 * - nativeCopyImageToClipboard: Copies base64-encoded images to system clipboard
 *
 */

import { test, expect, Page } from "@playwright/test";
import {
  deviceManager,
  getCurrentAppInfo,
  isFreshInstallEnabled,
} from "../utils/driver/device-manager";
import {
  downloadBase64FileWithPrefix,
  downloadBase64FileRaw,
  downloadAndVerifyFileExists,
  testInvalidBase64Download,
  testEmptyFilenameDownload,
  testFilenameCollision,
  copyImageToClipboardWithDataURL,
  copyImageToClipboardRaw,
  copyJPEGToClipboard,
  copyImageWithoutMimeType,
  testInvalidBase64Clipboard,
} from "../utils/playwright-helpers/bridge-file-operations";

test.describe("Bridge File Operations", () => {
  let device: any;
  let page: Page;
  const appInfo = getCurrentAppInfo();

  test.beforeAll(async () => {
    console.log(`🚀 Starting Bridge File Operations Test`);
    console.log(`📱 App: ${appInfo.name}`);
    console.log(`🔄 Fresh Install: ${isFreshInstallEnabled()}`);

    device = await deviceManager.connect();
    await deviceManager.launchApp(isFreshInstallEnabled(),
    );

    // Wait for app to load and get WebView page
    await deviceManager.wait(5000);
    page = await deviceManager.getWebViewPage();
    await deviceManager.wait(5000);

    console.log("✅ WebView page acquired and ready for tests");
  });

  test.afterAll(async () => {
    await deviceManager.close();
    console.log("✅ Test cleanup complete");
  });

  // ========================================
  // BASE64 FILE DOWNLOAD TESTS
  // ========================================

  test("Download base64 file with data URL prefix", async () => {
    console.log(`\n🎬 ================================`);
    console.log(`🎬 TEST: Download with Data URL Prefix`);
    console.log(`🎬 ================================\n`);

    const fileName = `test-prefix-${Date.now()}.png`;
    const result = await downloadBase64FileWithPrefix(page, fileName);

    expect(result.success).toBe(true);
    expect(result.filePath).toContain("/Download/");
    expect(result.filePath).toContain(fileName);
  });

  test("Download base64 file with raw base64 data", async () => {
    console.log(`\n🎬 ================================`);
    console.log(`🎬 TEST: Download with Raw Base64`);
    console.log(`🎬 ================================\n`);

    const fileName = `test-raw-${Date.now()}.png`;
    const result = await downloadBase64FileRaw(page, fileName);

    expect(result.success).toBe(true);
    expect(result.filePath).toContain("/Download/");
  });

  test("Downloaded file exists in Downloads folder", async () => {
    console.log(`\n🎬 ================================`);
    console.log(`🎬 TEST: File Existence Verification`);
    console.log(`🎬 ================================\n`);

    const fileName = `test-verify-${Date.now()}.png`;
    const { downloadResult, verified, statOutput } =
      await downloadAndVerifyFileExists(page, device, fileName);

    expect(downloadResult.success).toBe(true);
    expect(verified).toBe(true);
    expect(statOutput).toContain("File:");
  });

  test("Download fails with invalid base64 data", async () => {
    console.log(`\n🎬 ================================`);
    console.log(`🎬 TEST: Error Handling - Invalid Base64`);
    console.log(`🎬 ================================\n`);

    const fileName = `test-invalid-${Date.now()}.png`;
    const result = await testInvalidBase64Download(page, fileName);

    expect(result.success).toBe(false);
    expect(result.error).toBeTruthy();
  });

  test("Download fails with empty filename", async () => {
    console.log(`\n🎬 ================================`);
    console.log(`🎬 TEST: Error Handling - Empty Filename`);
    console.log(`🎬 ================================\n`);

    const result = await testEmptyFilenameDownload(page);

    expect(result.success).toBe(false);
    expect(result.error).toBeTruthy();
  });

  test("Handle filename collision with auto-increment", async () => {
    console.log(`\n🎬 ================================`);
    console.log(`🎬 TEST: Filename Collision Handling`);
    console.log(`🎬 ================================\n`);

    const fileName = `test-collision-${Date.now()}.png`;
    const { firstResult, secondResult, collisionHandled } =
      await testFilenameCollision(page, fileName);

    expect(firstResult.success).toBe(true);
    expect(firstResult.filePath).toContain(fileName);
    expect(secondResult.success).toBe(true);
    expect(secondResult.filePath).not.toBe(firstResult.filePath);
    expect(collisionHandled).toBe(true);
  });

  // ========================================
  // CLIPBOARD IMAGE COPY TESTS
  // ========================================

  test("Copy image to clipboard with data URL prefix", async () => {
    console.log(`\n🎬 ================================`);
    console.log(`🎬 TEST: Clipboard Copy with Data URL`);
    console.log(`🎬 ================================\n`);

    const result = await copyImageToClipboardWithDataURL(page);

    expect(result.success).toBe(true);
    expect(result.error).toBeNull();
  });

  test("Copy image to clipboard with raw base64", async () => {
    console.log(`\n🎬 ================================`);
    console.log(`🎬 TEST: Clipboard Copy with Raw Base64`);
    console.log(`🎬 ================================\n`);

    const result = await copyImageToClipboardRaw(page);

    expect(result.success).toBe(true);
    expect(result.error).toBeNull();
  });

  test("Copy JPEG image to clipboard", async () => {
    console.log(`\n🎬 ================================`);
    console.log(`🎬 TEST: Clipboard Copy JPEG`);
    console.log(`🎬 ================================\n`);

    const result = await copyJPEGToClipboard(page);

    expect(result.success).toBe(true);
    expect(result.error).toBeNull();
  });

  test("Copy image without mimeType defaults to PNG", async () => {
    console.log(`\n🎬 ================================`);
    console.log(`🎬 TEST: Clipboard Copy without MIME Type`);
    console.log(`🎬 ================================\n`);

    const result = await copyImageWithoutMimeType(page);

    expect(result.success).toBe(true);
    expect(result.error).toBeNull();
  });

  test("Clipboard copy fails with invalid base64 data", async () => {
    console.log(`\n🎬 ================================`);
    console.log(`🎬 TEST: Clipboard Error - Invalid Base64`);
    console.log(`🎬 ================================\n`);

    const result = await testInvalidBase64Clipboard(page);

    expect(result.success).toBe(false);
    expect(result.error).toBeTruthy();
  });
});
