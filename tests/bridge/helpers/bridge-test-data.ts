/**
 * Bridge Test Data
 * Sample base64 data and constants for bridge functionality tests
 *
 * Contains minimal valid base64 samples for PNG and PDF formats,
 * plus test data for error scenarios.
 */

// ── Test Data: Valid Samples ───────────────────────────────────────

/**
 * Minimal 1x1 red pixel PNG (100 bytes base64)
 * This is a valid PNG image that will display correctly
 */
export const SAMPLE_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';

/**
 * Minimal valid PDF (header + 1 empty page)
 * Starts with %PDF-1.4 magic bytes
 */
export const SAMPLE_PDF_BASE64 =
  'JVBERi0xLjQKJcOkw7zDtsO8CjIgMCBvYmoKPDwKL0xlbmd0aCAzIDAgUgovRmlsdGVyIC9GbGF0ZURlY29kZQo+PgpzdHJlYW0KeJwr5HIK4TI2UjBQMFAwAJEcHu4hLqFsLgCEtAVzCjIwADJTBVMLCwNLI1NTQ2NDQ1NDQyBnoIuzs5Ojp4uzs5MLl8sBZjUAMB0LJQplbmRzdHJlYW0KZW5kb2JqCgo0IDAgb2JqCjw8Ci9UeXBlIC9QYWdlCi9QYXJlbnQgMyAwIFIKL1Jlc291cmNlcyA8PAovRm9udCA8PAovRjEgOSAwIFIKPj4KPj4KL01lZGlhQm94IFswIDAgNjEyIDc5Ml0KL0NvbnRlbnRzIDIgMCBSCj4+CmVuZG9iagoKOSAwIG9iago8PAovVHlwZSAvRm9udAovU3VidHlwZSAvVHlwZTEKL0Jhc2VGb250IC9IZWx2ZXRpY2EKPj4KZW5kb2JqCgozIDAgb2JqCjw8Ci9UeXBlIC9QYWdlcwovS2lkcyBbNCAwIFJdCi9Db3VudCAxCi9UeXBlIC9DYXRhbG9nCi9QYWdlcyAzIDAgUgo+PgplbmRvYmoKCjEgMCBvYmoKPDwKL0NyZWF0aW9uRGF0ZSAoRDoyMDI0MDEwMTAwMDAwMCswMCcwMCcpCi9Qcm9kdWNlciAoQnJpZGdlIFRlc3QgUGF0dGVybikKPj4KZW5kb2JqCgp4cmVmCjAgMTAKMDAwMDAwMDAwMCA2NTUzNSBmIAowMDAwMDAwNTc1IDAwMDAwIG4gCjAwMDAwMDAwMDkgMDAwMDAgbiAKMDAwMDAwMDcxNiAwMDAwMCBuIAowMDAwMDAwNDE1IDAwMDAwIG4gCjAwMDAwMDAwMDAgMDAwMDAgbiAKMDAwMDAwMDAwMCAwMDAwMCBuIAowMDAwMDAwMDAwIDAwMDAwIG4gCjAwMDAwMDAwMDAgMDAwMDAgbiAKMDAwMDAwMDYyMSAwMDAwMCBuIAp0cmFpbGVyCjw8Ci9TaXplIDEwCi9Sb290IDMgMCBSCj4+CnN0YXJ0eHJlZgo3MzAKJSVFT0Y=';

/**
 * Same PNG but with data URI prefix (should be auto-stripped by bridge)
 */
export const SAMPLE_PNG_WITH_DATA_URI = `data:image/png;base64,${SAMPLE_PNG_BASE64}`;

// ── Test Data: Error Scenarios ─────────────────────────────────────

/**
 * WebP image header (RIFF magic bytes + WEBP)
 * Will be rejected by clipboard.copyImage()
 */
export const SAMPLE_WEBP_BASE64 = 'UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA';

/**
 * Invalid base64 string that will fail decoding
 */
export const INVALID_BASE64 = '!!!not-valid-base64-data!!!@#$%^&*';

/**
 * Whitespace-only string for testing filename validation
 */
export const WHITESPACE_ONLY = '   \n\t  ';

// ── Test File Names ────────────────────────────────────────────────

/**
 * Standardized test file names with timestamp prefix to avoid conflicts
 * and enable cleanup
 */
export function getTestFileNames(timestamp: string = Date.now().toString()) {
  return {
    png: `bridge-test-${timestamp}.png`,
    pdf: `bridge-test-${timestamp}.pdf`,
    collision: `bridge-collision-${timestamp}.png`,
  };
}

/**
 * Static test file names for simple cases (backward compatibility)
 */
export const TEST_FILE_NAMES = {
  png: 'bridge-test-image.png',
  pdf: 'bridge-test-document.pdf',
  collision: 'bridge-collision-test.png',
  empty: '',
  whitespaceOnly: '   ',
};

// ── Type Declarations ──────────────────────────────────────────────

/**
 * Bridge method response structure
 */
export type BridgeResponse = {
  success: boolean;
  filePath?: string;
  error?: string;
  jsError?: boolean; // Set when error came from JS-side validation (not native)
};

/**
 * Download options for window.lighthouse.download.base64File()
 */
export type DownloadOptions = {
  base64Data: string;
  fileName: string;
  mimeType?: string | null;
  showNotification?: boolean;
};

/**
 * Clipboard options for window.lighthouse.clipboard.copyImage()
 */
export type ClipboardOptions = {
  base64Data: string;
  mimeType?: string;
};

/**
 * Test result counter
 */
export type TestCounters = {
  passed: number;
  failed: number;
};
