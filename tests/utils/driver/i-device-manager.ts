/**
 * IDeviceManager — shared interface for Android and iOS device managers.
 *
 * Both AndroidDeviceManager and IOSDeviceManager implement this interface,
 * which means all sanity helpers can be written against IDeviceManager
 * and work on either platform without modification.
 */

import type { Page } from '@playwright/test';

export interface IDeviceManager {
  /**
   * Connect to device (ADB for Android, Appium for iOS).
   * Resolves when the device is ready to receive commands.
   */
  connect(): Promise<unknown>;

  /**
   * Launch (or re-launch) the app.
   * @param freshInstall - If true, uninstall + reinstall before launching.
   */
  launchApp(freshInstall?: boolean): Promise<void>;

  /**
   * Acquire the Playwright Page backed by the app's WebView.
   * Android: Playwright Android API
   * iOS:     Appium → WebView context → wrapped Page-like proxy
   */
  getPage(): Promise<Page>;

  /**
   * Handle the OS notification permission dialog that appears after first launch.
   * No-op if the dialog is not present.
   */
  handleNotificationPermission(): Promise<void>;

  /**
   * Close/terminate the device session and clean up resources.
   */
  close(): Promise<void>;

  /**
   * Returns true if the device is connected.
   */
  isConnected(): boolean;

  /**
   * Wait helper (convenience).
   */
  wait(ms: number): Promise<void>;

  /**
   * Acquire the Playwright Page backed by the app's WebView.
   * Alias for getPage() — kept for backward compatibility with Android helpers.
   */
  getWebViewPage(): Promise<Page>;

  /**
   * Switch to WebView context (iOS-specific, no-op on Android).
   */
  switchToWebView?(): Promise<void>;

  /**
   * Recover WDA connection after loss (iOS-specific).
   */
  recoverWdaConnection?(): Promise<any>;

  /**
   * Switch to Native context (iOS WebdriverIO-specific).
   */
  switchToNative?(): Promise<void>;

  /**
   * Get all available contexts (iOS WebdriverIO-specific).
   */
  getContexts?(): Promise<any[]>;

  /**
   * Take a screenshot and save to path.
   */
  screenshot?(path: string): Promise<any>;

  /**
   * Start a keep-awake monitor (GCP/CI-specific).
   */
  startKeepAwakeMonitor?(): (() => void) | void;

  /**
   * Return the raw underlying driver (AndroidDevice or WebdriverIO Browser).
   * Typed as unknown to avoid coupling to platform-specific types.
   */
  getDriver?(): unknown;

  /**
   * Run a shell command on the device.
   * Android: ADB shell. iOS: no-op (returns empty string) — iOS has no equivalent.
   */
  runShellCommand?(command: string): Promise<string>;
}
