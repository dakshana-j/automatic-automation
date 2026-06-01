/**
 * Jest configuration — used for iOS tests only.
 * Android tests run via Playwright (playwright.config.ts).
 *
 * Usage:
 *   PLATFORM=ios pnpm test:sanity:ios
 *   npx tsx tests/sanity/sanity-flow.spec.ts
 */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['**/tests/**/*.spec.ts'],
  maxWorkers: 1, // Force serial execution for mobile automation (one device at a time)
  reporters: [
    'default',
    [
      'jest-html-reporter',
      {
        pageTitle: 'Lighthouse Tests - Report',
        outputPath: 'test-results/reports/index.html',
        includeFailureMsg: true,
        includeConsoleLog: true,
        dateFormat: 'yyyy-mm-dd HH:MM:ss',
        sort: 'status',
        executionTimeWarningThreshold: 5,
        customScriptPath: null,
        theme: 'darkTheme',
        attach: true,
        attachments: true,
        screenshotPath: 'test-results/screenshots',
      },
    ],
  ],
  testTimeout: 600000,
};
