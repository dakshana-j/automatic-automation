/**
 * Bridge File Operations Helper
 *
 * Utility functions for testing async bridge methods for file operations:
 * - nativeDownloadBase64File: Downloads base64-encoded files to Downloads folder
 * - nativeCopyImageToClipboard: Copies base64-encoded images to system clipboard
 */

import { expect, type Page, type AndroidDevice } from "@playwright/test";

// TypeScript declarations for bridge methods
declare global {
  interface Window {
    lighthouse: {
      download: {
        base64File: (options: {
          base64Data: string;
          fileName: string;
          mimeType?: string;
          showNotification?: boolean;
        }) => Promise<{
          success: boolean;
          filePath?: string;
          error?: string;
        }>;
      };
      clipboard: {
        copyImage: (options: {
          base64Data: string;
          mimeType?: string;
        }) => Promise<{
          success: boolean;
          error?: string;
        }>;
      };
    };
  }
}

// Test data constants
export const TEST_IMAGE_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAUAAAAFCAYAAACNbyblAAAAHElEQVQI12P4//8/w38GIAXDIBKE0DHxgljNBAAO9TXL0Y4OHwAAAABJRU5ErkJggg=="; // 5x5 red dot PNG
export const TEST_JPEG_BASE64 =
  "/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCwAA8A/9k="; // 1x1 JPEG

// ========================================
// DOWNLOAD HELPER FUNCTIONS
// ========================================

/**
 * Download base64 file with data URL prefix
 */
export async function downloadBase64FileWithPrefix(
  page: Page,
  fileName: string,
): Promise<{ success: boolean; filePath?: string; error?: string }> {
  console.log(`📁 Filename: ${fileName}`);

  const result = await page.evaluate(
    async ({ base64, name }) => {
      return await window.lighthouse.download.base64File({
        base64Data: `data:image/png;base64,${base64}`,
        fileName: name,
        mimeType: "image/png",
        showNotification: false,
      });
    },
    { base64: TEST_IMAGE_BASE64, name: fileName },
  );

  console.log(`✅ Downloaded to: ${result.filePath}`);
  return result;
}

/**
 * Download base64 file with raw base64 data (no prefix)
 */
export async function downloadBase64FileRaw(
  page: Page,
  fileName: string,
): Promise<{ success: boolean; filePath?: string; error?: string }> {
  console.log(`📁 Filename: ${fileName}`);

  const result = await page.evaluate(
    async ({ base64, name }) => {
      return await window.lighthouse.download.base64File({
        base64Data: base64,
        fileName: name,
        showNotification: false,
      });
    },
    { base64: TEST_IMAGE_BASE64, name: fileName },
  );

  console.log(`✅ Downloaded to: ${result.filePath}`);
  return result;
}

/**
 * Download file and verify it exists on device filesystem
 */
export async function downloadAndVerifyFileExists(
  page: Page,
  device: AndroidDevice,
  fileName: string,
): Promise<{ downloadResult: any; verified: boolean; statOutput?: string }> {
  console.log(`📁 Filename: ${fileName}`);

  const result = await page.evaluate(
    async ({ base64, name }) => {
      return await window.lighthouse.download.base64File({
        base64Data: base64,
        fileName: name,
        showNotification: false,
      });
    },
    { base64: TEST_IMAGE_BASE64, name: fileName },
  );

  // Verify file exists using ADB shell
  console.log(`🔍 Verifying file on device: /sdcard/Download/${fileName}`);
  const statOutput = await device.shell(`stat /sdcard/Download/${fileName}`);

  console.log(`✅ File verified on device filesystem`);

  return {
    downloadResult: result,
    verified: statOutput.toString().includes("File:"),
    statOutput: statOutput.toString(),
  };
}

/**
 * Test download with invalid base64 data (should fail)
 */
export async function testInvalidBase64Download(
  page: Page,
  fileName: string,
): Promise<{ success: boolean; error?: string }> {
  console.log(`⚠️  Expecting failure with invalid base64 data`);

  const result = await page.evaluate(
    async ({ name }) => {
      try {
        return await window.lighthouse.download.base64File({
          base64Data: "invalid-base64-!!!@#$",
          fileName: name,
          showNotification: false,
        });
      } catch (error: any) {
        return error;
      }
    },
    { name: fileName },
  );

  console.log(`✅ Error caught: ${result.error}`);
  return result;
}

/**
 * Test download with empty filename (should fail)
 */
export async function testEmptyFilenameDownload(
  page: Page,
): Promise<{ success: boolean; error?: string }> {
  console.log(`⚠️  Expecting failure with empty filename`);

  const result = await page.evaluate(
    async ({ base64 }) => {
      try {
        return await window.lighthouse.download.base64File({
          base64Data: base64,
          fileName: "",
          showNotification: false,
        });
      } catch (error: any) {
        return error;
      }
    },
    { base64: TEST_IMAGE_BASE64 },
  );

  console.log(`✅ Error caught: ${result.error}`);
  return result;
}

/**
 * Test filename collision with auto-increment
 */
export async function testFilenameCollision(
  page: Page,
  fileName: string,
): Promise<{
  firstResult: any;
  secondResult: any;
  collisionHandled: boolean;
}> {
  console.log(`📁 Filename: ${fileName}`);

  // Download first file
  const result1 = await page.evaluate(
    async ({ base64, name }) => {
      return await window.lighthouse.download.base64File({
        base64Data: base64,
        fileName: name,
        showNotification: false,
      });
    },
    { base64: TEST_IMAGE_BASE64, name: fileName },
  );

  console.log(`✅ First file: ${result1.filePath}`);

  // Download second file with same name
  const result2 = await page.evaluate(
    async ({ base64, name }) => {
      return await window.lighthouse.download.base64File({
        base64Data: base64,
        fileName: name,
        showNotification: false,
      });
    },
    { base64: TEST_IMAGE_BASE64, name: fileName },
  );

  const collisionHandled =
    result2.filePath !== result1.filePath && result2.filePath?.includes("(1)");

  console.log(`✅ Second file (auto-incremented): ${result2.filePath}`);

  return {
    firstResult: result1,
    secondResult: result2,
    collisionHandled,
  };
}

// ========================================
// CLIPBOARD HELPER FUNCTIONS
// ========================================

/**
 * Copy image to clipboard with data URL prefix
 */
export async function copyImageToClipboardWithDataURL(
  page: Page,
): Promise<{ success: boolean; error?: string | null }> {
  const result = await page.evaluate(
    async ({ base64 }) => {
      return await window.lighthouse.clipboard.copyImage({
        base64Data: `data:image/png;base64,${base64}`,
        mimeType: "image/png",
      });
    },
    { base64: TEST_IMAGE_BASE64 },
  );

  console.log(`✅ Image copied to clipboard`);
  return result;
}

/**
 * Copy image to clipboard with raw base64 data
 */
export async function copyImageToClipboardRaw(
  page: Page,
): Promise<{ success: boolean; error?: string | null }> {
  const result = await page.evaluate(
    async ({ base64 }) => {
      return await window.lighthouse.clipboard.copyImage({
        base64Data: base64,
        mimeType: "image/png",
      });
    },
    { base64: TEST_IMAGE_BASE64 },
  );

  console.log(`✅ Image copied to clipboard`);
  return result;
}

/**
 * Copy JPEG image to clipboard
 */
export async function copyJPEGToClipboard(
  page: Page,
): Promise<{ success: boolean; error?: string | null }> {
  const result = await page.evaluate(
    async ({ base64 }) => {
      return await window.lighthouse.clipboard.copyImage({
        base64Data: base64,
        mimeType: "image/jpeg",
      });
    },
    { base64: TEST_JPEG_BASE64 },
  );

  console.log(`✅ JPEG image copied to clipboard`);
  return result;
}

/**
 * Copy image without mimeType (should default to PNG)
 */
export async function copyImageWithoutMimeType(
  page: Page,
): Promise<{ success: boolean; error?: string | null }> {
  const result = await page.evaluate(
    async ({ base64 }) => {
      return await window.lighthouse.clipboard.copyImage({
        base64Data: base64,
      });
    },
    { base64: TEST_IMAGE_BASE64 },
  );

  console.log(`✅ Image copied (defaulted to PNG)`);
  return result;
}

/**
 * Test clipboard copy with invalid base64 data (should fail)
 */
export async function testInvalidBase64Clipboard(
  page: Page,
): Promise<{ success: boolean; error?: string }> {
  console.log(`⚠️  Expecting failure with invalid base64`);

  const result = await page.evaluate(async () => {
    try {
      return await window.lighthouse.clipboard.copyImage({
        base64Data: "invalid-base64-!!!@#$",
        mimeType: "image/png",
      });
    } catch (error: any) {
      return error;
    }
  });

  console.log(`✅ Error caught: ${result.error}`);
  return result;
}
