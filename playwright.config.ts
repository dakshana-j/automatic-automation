import { defineConfig, devices } from '@playwright/test';
import dotenv from 'dotenv';
import path from 'path';

// Load environment variables from tests/.env file
dotenv.config({ path: path.resolve(process.cwd(), 'tests/.env') });

// Load CI environment if available
if (process.env.CI) {
  dotenv.config({ path: path.resolve(process.cwd(), 'tests/.env.ci') });
}

/**
 * Unified Playwright Configuration
 *
 * PLATFORM env var selects which project to run:
 *   PLATFORM=android  → uses 'android' project  (Playwright Android API)
 *   PLATFORM=ios      → uses 'ios' project       (Playwright test runner + Appium/WebdriverIO via Page proxy)
 */
export default defineConfig({
  testDir: './tests',

  /* Match all spec files */
  testMatch: '**/*.spec.ts',

  /* Timeout for each test */
  timeout: process.env.CI ? 300000 : 240000, // 5 min CI, 4 min local

  /* Timeout for expect() assertions */
  expect: {
    timeout: 10000,
  },

  /* Run tests sequentially - mobile device can only run one test at a time */
  fullyParallel: false,
  workers: 1,

  /* Fail on .only() in CI */
  forbidOnly: !!process.env.CI,
  retries: 0,

  /* Reporter configuration */
  reporter: [
    ['list'],
    [
      'html',
      {
        open: process.env.CI ? 'never' : 'on-failure',
        outputFolder: './test-results/reports/playwright-report',
      },
    ],
    ['junit', { outputFile: './test-results/junit.xml' }],
  ],

  /* Output folder for test artifacts */
  outputDir: './test-results/playwright-artifacts',

  /* Shared settings for all projects */
  use: {
    /* Collect trace on failure */
    trace: 'on',

    /* Screenshot on failure */
    screenshot: 'on',

    /* Video recording */
    video: {
      mode: 'on',
      size: { width: 1280, height: 720 },
    },

    /* Action timeout */
    actionTimeout: 10000,
    navigationTimeout: 30000,
  },

  /* Projects */
  projects: [
    {
      name: 'android',
      use: {
        // Disable built-in screenshot/video — we use manual screenrecord for Android
        screenshot: 'off',
        video: 'off',
      },
    },
    {
      name: 'ios',
      use: {
        // iOS tests drive the device via Appium/WebdriverIO through a Page proxy.
        // Built-in Playwright screenshot/video are not applicable — Appium handles it.
        screenshot: 'off',
        video: 'off',
      },
    },
  ],
});
