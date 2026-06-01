/**
 * Test Reporter Types
 * 
 * Type definitions for test reporting system.
 * Uses 'type' instead of 'interface' per project conventions.
 */

/**
 * Status of a test phase
 */
export type PhaseStatus = 'passed' | 'failed' | 'skipped';

/**
 * Overall test result status
 */
export type TestStatus = 'passed' | 'failed';

/**
 * Result of a single test phase
 */
export type PhaseResult = {
  name: string;
  status: PhaseStatus;
  duration: number;  // milliseconds
  error?: string;
  screenshotPath?: string;
  screenshotBase64?: string;  // For embedding in HTML
};

/**
 * Device information for the report
 */
export type DeviceInfo = {
  name: string;
  udid: string;
  platformVersion: string;
  deviceType: 'real' | 'simulator';
};

/**
 * App information for the report
 */
export type AppInfo = {
  displayName: string;
  bundleId: string;
  flavor: string;
};

/**
 * Test metadata
 */
export type TestMetadata = {
  phoneNumber: string;
  merchantName: string;
  shopName: string;
};

/**
 * Complete test report
 */
export type TestReport = {
  testName: string;
  startTime: Date;
  endTime: Date;
  duration: number;  // milliseconds
  status: TestStatus;
  device: DeviceInfo;
  app: AppInfo;
  metadata: TestMetadata;
  phases: PhaseResult[];
  recordingPath?: string;
  passedCount: number;
  failedCount: number;
  skippedCount: number;
  totalCount: number;
};

/**
 * Report generation options
 */
export type ReportOptions = {
  openOnFailure?: boolean;  // Auto-open in browser on failure
  embedScreenshots?: boolean;  // Embed screenshots as base64 in HTML
  embedRecording?: boolean;  // NOT recommended (files are large)
  outputDir?: string;  // Custom output directory
};
