/**
 * iOS App Installer - Handles IPA build and installation for real devices.
 *
 * Ported from lighthouse-ios/tests/utils/app-installer.ts so that
 * lighthouse-tests is the single entry-point for both Android and iOS
 * test flows, including fresh-install scenarios.
 *
 * This module automates:
 * 1. Checking if the app is installed
 * 2. Building an archive with xcodebuild using the correct scheme
 * 3. Exporting an IPA
 * 4. Installing on a real device via ideviceinstaller
 *
 * The Xcode workspace is expected to live in lighthouse-ios (IOS_REPO_PATH).
 * APP_FLAVOR controls which scheme is used:
 *   prod  → Lighthouse Release  (bundle: in.juspay.lighthouse)
 *   beta  → Lighthouse          (bundle: in.juspay.lighthouse.beta)
 *   local → Lighthouse Local    (bundle: in.juspay.lighthouse.dev)
 */

import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { getDashboardUrl } from '../../config/app.config.js';

// Scheme mapping based on APP_FLAVOR
const SCHEME_CONFIG: Record<string, { scheme: string; bundleId: string; configuration: string }> = {
  prod: {
    scheme: 'Lighthouse Release',
    bundleId: 'in.juspay.lighthouse',
    configuration: 'Release',
  },
  beta: {
    scheme: 'Lighthouse',
    bundleId: 'in.juspay.lighthouse.beta',
    configuration: 'Beta',
  },
  local: {
    scheme: 'Lighthouse Local',
    bundleId: 'in.juspay.lighthouse.dev',
    configuration: 'Debug',
  },
};

function getSchemeConfig(flavor: string) {
  const config = SCHEME_CONFIG[flavor];
  if (!config) {
    throw new Error(
      `Unknown APP_FLAVOR: ${flavor}. Must be one of: ${Object.keys(SCHEME_CONFIG).join(', ')}`
    );
  }
  return config;
}

export interface InstallResult {
  success: boolean;
  bundleId: string;
  message: string;
}

export class AppInstaller {
  private workspaceRoot: string;
  private buildDir: string;
  private archivePath: string;
  private ipaDir: string;
  private exportOptionsPath: string;

  /**
   * @param workspaceRoot - absolute path to the lighthouse-ios repo root
   *                        (i.e. the directory that contains the .xcodeproj)
   */
  constructor(workspaceRoot: string) {
    this.workspaceRoot = workspaceRoot;
    this.buildDir = path.join(workspaceRoot, 'build');
    this.archivePath = path.join(this.buildDir, 'Lighthouse.xcarchive');
    this.ipaDir = path.join(this.buildDir, 'ipa');
    this.exportOptionsPath = path.join(this.buildDir, 'ExportOptions.plist');
  }

  /** Execute a shell command from workspaceRoot. */
  private exec(command: string, options: { silent?: boolean } = {}): string {
    try {
      return execSync(command, {
        cwd: this.workspaceRoot,
        encoding: 'utf-8',
        stdio: options.silent ? 'pipe' : 'inherit',
      });
    } catch (error) {
      if (options.silent) return '';
      throw error;
    }
  }

  /** Check that required CLI tools are present on PATH. */
  checkPrerequisites(): { satisfied: boolean; missing: string[] } {
    const missing: string[] = [];

    try { execSync('which ideviceinstaller', { stdio: 'pipe' }); }
    catch { missing.push('ideviceinstaller (brew install ideviceinstaller)'); }

    try { execSync('which xcodebuild', { stdio: 'pipe' }); }
    catch { missing.push('xcodebuild (install Xcode)'); }

    try { execSync('which idevice_id', { stdio: 'pipe' }); }
    catch { missing.push('libimobiledevice (brew install libimobiledevice)'); }

    return { satisfied: missing.length === 0, missing };
  }

  /** Return true if the app bundle is present on the given device. */
  isAppInstalled(udid: string, bundleId: string): boolean {
    try {
      const result = execSync(
        `ideviceinstaller list -u ${udid} 2>/dev/null | grep "${bundleId}"`,
        { encoding: 'utf-8', stdio: 'pipe' }
      );
      return result.includes(bundleId);
    } catch {
      return false;
    }
  }

  /**
   * No-op: Portal URL is determined by scheme/configuration, not Info.plist.
   * Kept for backward compatibility.
   */
  restorePortalUrl(): void {}

  /** Write ExportOptions.plist to buildDir. */
  createExportOptions(teamId: string): void {
    console.log('📝 Creating ExportOptions.plist...');
    const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>method</key>
    <string>development</string>
    <key>teamID</key>
    <string>${teamId}</string>
    <key>signingStyle</key>
    <string>automatic</string>
</dict>
</plist>`;
    fs.mkdirSync(this.buildDir, { recursive: true });
    fs.writeFileSync(this.exportOptionsPath, plist);
  }

  /**
   * Run xcodebuild archive.
   * Uses a separate DerivedData path to avoid conflicts with Xcode GUI.
   */
  buildArchive(scheme: string, configuration: string): boolean {
    console.log(`\n🔨 Building archive...`);
    console.log(`   Scheme: ${scheme}`);
    console.log(`   Configuration: ${configuration}`);

    const derivedDataPath = path.join(this.buildDir, 'DerivedData');
    console.log(`   DerivedData: ${derivedDataPath}`);
    console.log(`   (This may take a few minutes...)`);

    try {
      const output = execSync(
        `xcodebuild -scheme "${scheme}" -configuration ${configuration} ` +
        `-destination "generic/platform=iOS" -archivePath "${this.archivePath}" ` +
        `-derivedDataPath "${derivedDataPath}" archive 2>&1`,
        { cwd: this.workspaceRoot, encoding: 'utf-8', maxBuffer: 50 * 1024 * 1024 }
      );
      if (
        output.includes('ARCHIVE SUCCEEDED') ||
        output.includes('** ARCHIVE SUCCEEDED **')
      ) {
        console.log('✅ Archive build succeeded');
      } else {
        console.log('✅ Archive build succeeded');
      }
      return true;
    } catch (error) {
      console.error('❌ Archive build failed');
      const errorOutput = (error as { stdout?: string }).stdout || '';
      const lines = errorOutput.split('\n');
      console.error('\nBuild output (last 20 lines):');
      console.error(lines.slice(-20).join('\n'));
      return false;
    }
  }

  private getIPAFilename(flavor: string): string {
    return `Lighthouse-${flavor}.ipa`;
  }

  getIPAPath(flavor: string): string {
    return path.join(this.ipaDir, this.getIPAFilename(flavor));
  }

  /** Export the xcarchive to an IPA file named after the flavor. */
  exportIPA(flavor: string): string | null {
    console.log('\n📦 Exporting IPA...');
    const tempExportDir = path.join(this.buildDir, 'ipa-export-temp');

    try {
      if (fs.existsSync(tempExportDir)) fs.rmSync(tempExportDir, { recursive: true });
      if (!fs.existsSync(this.ipaDir)) fs.mkdirSync(this.ipaDir, { recursive: true });

      execSync(
        `xcodebuild -exportArchive -archivePath "${this.archivePath}" ` +
        `-exportPath "${tempExportDir}" -exportOptionsPlist "${this.exportOptionsPath}" 2>&1`,
        { cwd: this.workspaceRoot, encoding: 'utf-8', maxBuffer: 50 * 1024 * 1024 }
      );

      const files = fs.readdirSync(tempExportDir);
      const ipaFile = files.find((f) => f.endsWith('.ipa'));

      if (ipaFile) {
        const exportedIpaPath = path.join(tempExportDir, ipaFile);
        const finalIpaPath = this.getIPAPath(flavor);
        fs.copyFileSync(exportedIpaPath, finalIpaPath);
        fs.rmSync(tempExportDir, { recursive: true });
        console.log(`✅ IPA exported: ${finalIpaPath}`);
        return finalIpaPath;
      }

      console.error('❌ No IPA file found after export');
      return null;
    } catch {
      console.error('❌ IPA export failed');
      if (fs.existsSync(tempExportDir)) fs.rmSync(tempExportDir, { recursive: true });
      return null;
    }
  }

  /** Install an IPA on a real device via ideviceinstaller. */
  installIPA(udid: string, ipaPath: string): boolean {
    console.log(`\n📲 Installing IPA on device...`);
    console.log(`   UDID: ${udid}`);
    console.log(`   IPA: ${ipaPath}`);
    try {
      execSync(`ideviceinstaller install -u ${udid} "${ipaPath}"`, {
        stdio: 'inherit',
        encoding: 'utf-8',
      });
      console.log('✅ IPA installed successfully');
      return true;
    } catch {
      console.error('❌ IPA installation failed');
      return false;
    }
  }

  /** Uninstall the app from a real device. */
  uninstallApp(udid: string, bundleId: string): boolean {
    console.log(`🗑️ Uninstalling ${bundleId}...`);
    try {
      execSync(`ideviceinstaller uninstall -u ${udid} ${bundleId}`, { stdio: 'pipe' });
      console.log('✅ App uninstalled');
      return true;
    } catch {
      console.log('ℹ️ App was not installed');
      return false;
    }
  }

  private canReuseExistingIPA(flavor: string, maxAgeHours = 24): boolean {
    const ipaPath = this.getIPAPath(flavor);
    if (!fs.existsSync(ipaPath)) return false;
    try {
      const stats = fs.statSync(ipaPath);
      const ageMs = Date.now() - stats.mtimeMs;
      if (ageMs < maxAgeHours * 60 * 60 * 1000) {
        const ageHours = (ageMs / (1000 * 60 * 60)).toFixed(1);
        console.log(`📦 Found existing IPA (${ageHours}h old)`);
        return true;
      }
    } catch { /* ignore */ }
    return false;
  }

  /**
   * Main entry point: build and install the app for the specified flavor.
   *
   * Environment variables honoured:
   *   SKIP_BUILD=true   – use existing IPA, skip xcodebuild
   *   REUSE_IPA=false   – force a rebuild even if a recent IPA exists (default: reuse)
   */
  async buildAndInstall(
    flavor: string,
    udid: string,
    teamId: string,
    options: { freshInstall?: boolean; skipIfInstalled?: boolean; reuseIPA?: boolean } = {}
  ): Promise<InstallResult> {
    const { freshInstall = false, skipIfInstalled = true } = options;
    const skipBuild = process.env.SKIP_BUILD?.toLowerCase() === 'true';
    const reuseIPA = options.reuseIPA ?? (process.env.REUSE_IPA?.toLowerCase() !== 'false');

    const schemeConfig = getSchemeConfig(flavor);
    const { scheme, bundleId, configuration } = schemeConfig;
    const portalUrl = getDashboardUrl();

    console.log('\n' + '═'.repeat(60));
    console.log('📱 APP INSTALLER - Real Device Build & Install');
    console.log('═'.repeat(60));
    console.log(`   Flavor:      ${flavor.toUpperCase()}`);
    console.log(`   Bundle ID:   ${bundleId}`);
    console.log(`   Scheme:      ${scheme}`);
    console.log(`   Config:      ${configuration}`);
    console.log(`   Device UDID: ${udid}`);
    console.log(`   Repo:        ${this.workspaceRoot}`);
    console.log(`   Skip Build:  ${skipBuild ? 'YES' : 'NO'}`);
    console.log(`   Reuse IPA:   ${reuseIPA ? 'YES (if available)' : 'NO'}`);
    console.log('═'.repeat(60));

    const prereqs = this.checkPrerequisites();
    if (!prereqs.satisfied) {
      return {
        success: false,
        bundleId,
        message: `Missing prerequisites: ${prereqs.missing.join(', ')}`,
      };
    }

    const isInstalled = this.isAppInstalled(udid, bundleId);

    if (isInstalled && skipIfInstalled && !freshInstall) {
      console.log('\n✅ App already installed, skipping build');
      return { success: true, bundleId, message: 'App already installed' };
    }

    if (isInstalled && freshInstall) {
      this.uninstallApp(udid, bundleId);
    }

    console.log(`\n📝 Using scheme '${scheme}' with configuration '${configuration}'`);
    console.log(`   Portal URL will be: ${portalUrl}`);

    let ipaPath: string | null = null;
    const existingIpaPath = this.getIPAPath(flavor);

    if (skipBuild) {
      console.log('\n⏭️  SKIP_BUILD=true - Skipping archive build');
      if (fs.existsSync(existingIpaPath)) {
        ipaPath = existingIpaPath;
        console.log(`   Using existing IPA: ${ipaPath}`);
      } else {
        return {
          success: false,
          bundleId,
          message: `SKIP_BUILD=true but no IPA found for ${flavor}. Build first.`,
        };
      }
    } else if (reuseIPA && this.canReuseExistingIPA(flavor, 24)) {
      console.log('\n♻️  Reusing existing IPA (set REUSE_IPA=false to force rebuild)');
      ipaPath = existingIpaPath;
    } else {
      console.log('\n🔨 Starting full build...');
      this.createExportOptions(teamId);

      if (!this.buildArchive(scheme, configuration)) {
        return { success: false, bundleId, message: 'Archive build failed' };
      }

      ipaPath = this.exportIPA(flavor);
      if (!ipaPath) {
        return { success: false, bundleId, message: 'IPA export failed' };
      }
    }

    if (!this.installIPA(udid, ipaPath)) {
      return { success: false, bundleId, message: 'IPA installation failed' };
    }

    if (this.isAppInstalled(udid, bundleId)) {
      console.log('\n✅ App installation verified');
      return { success: true, bundleId, message: 'App built and installed successfully' };
    }

    return { success: false, bundleId, message: 'App installation could not be verified' };
  }
}

/**
 * Convenience wrapper — pass the lighthouse-ios repo root as workspaceRoot.
 */
export async function ensureAppInstalled(
  workspaceRoot: string,
  flavor: string,
  udid: string,
  teamId: string,
  freshInstall = false
): Promise<InstallResult> {
  const installer = new AppInstaller(workspaceRoot);
  return installer.buildAndInstall(flavor, udid, teamId, {
    freshInstall,
    skipIfInstalled: !freshInstall,
  });
}

export default AppInstaller;
