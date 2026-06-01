/**
 * Test Reporter - HTML Report Generator
 * 
 * Generates self-contained HTML reports with:
 * - Test summary (pass/fail counts, duration, device info)
 * - Phase-by-phase results with expand/collapse
 * - Embedded screenshots for failures
 * - Links to recordings
 * 
 * Usage:
 *   const reporter = new TestReporter('Sanity Test');
 *   reporter.setDeviceInfo({ name, udid, platformVersion, deviceType });
 *   reporter.setAppInfo({ displayName, bundleId, flavor });
 *   
 *   reporter.startPhase('Login');
 *   // ... run phase ...
 *   reporter.endPhase('passed');  // or 'failed', 'skipped'
 *   
 *   const reportPath = await reporter.generateReport();
 */

import * as fs from 'fs';
import * as path from 'path';
import { execSync } from 'child_process';
import type {
  PhaseResult,
  PhaseStatus,
  TestReport,
  TestStatus,
  DeviceInfo,
  AppInfo,
  TestMetadata,
  ReportOptions,
} from '../types/report.types.js';
import { getScreenshotBase64FromFile } from './screenshot-helper.js';

// Results directory
const RESULTS_DIR = path.resolve(process.cwd(), 'test-results');
const REPORTS_DIR = path.join(RESULTS_DIR, 'reports');
const SCREENSHOTS_DIR = path.join(RESULTS_DIR, 'screenshots');
const RECORDINGS_DIR = path.join(RESULTS_DIR, 'recordings');

/**
 * Clean all test results (reports, screenshots, recordings)
 * Called at the start of each test run to ensure fresh results
 */
export function cleanTestResults(): void {
  console.log('🧹 Cleaning previous test results...');
  
  const dirsToClean = [REPORTS_DIR, SCREENSHOTS_DIR, RECORDINGS_DIR];
  
  for (const dir of dirsToClean) {
    try {
      if (fs.existsSync(dir)) {
        const files = fs.readdirSync(dir);
        for (const file of files) {
          fs.unlinkSync(path.join(dir, file));
        }
        console.log(`   ✓ Cleaned ${path.basename(dir)}/`);
      }
    } catch (error) {
      console.warn(`   ⚠️ Could not clean ${dir}: ${(error as Error).message}`);
    }
  }
}

/**
 * Test Reporter class
 */
export class TestReporter {
  private testName: string;
  private startTime: Date;
  private endTime: Date | null = null;
  private device: DeviceInfo | null = null;
  private app: AppInfo | null = null;
  private metadata: TestMetadata | null = null;
  private phases: PhaseResult[] = [];
  private recordingPath: string | null = null;
  private currentPhase: { name: string; startTime: number } | null = null;

  constructor(testName: string) {
    this.testName = testName;
    this.startTime = new Date();
  }

  /**
   * Set device information
   */
  setDeviceInfo(device: DeviceInfo): void {
    this.device = device;
  }

  /**
   * Set app information
   */
  setAppInfo(app: AppInfo): void {
    this.app = app;
  }

  /**
   * Set test metadata
   */
  setMetadata(metadata: TestMetadata): void {
    this.metadata = metadata;
  }

  /**
   * Set recording path
   */
  setRecordingPath(recordingPath: string): void {
    this.recordingPath = recordingPath;
  }

  /**
   * Start a new phase
   */
  startPhase(name: string): void {
    this.currentPhase = { name, startTime: Date.now() };
  }

  /**
   * End current phase with status
   */
  endPhase(
    status: PhaseStatus,
    options?: { error?: string; screenshotPath?: string }
  ): void {
    if (!this.currentPhase) {
      console.warn('⚠️ No phase in progress to end');
      return;
    }

    const duration = Date.now() - this.currentPhase.startTime;

    const result: PhaseResult = {
      name: this.currentPhase.name,
      status,
      duration,
      error: options?.error,
      screenshotPath: options?.screenshotPath,
    };

    this.phases.push(result);
    this.currentPhase = null;
  }

  /**
   * Add a completed phase result directly
   */
  addPhaseResult(result: PhaseResult): void {
    this.phases.push(result);
  }

  /**
   * Get current statistics
   */
  getStats(): { passed: number; failed: number; skipped: number; total: number } {
    const passed = this.phases.filter(p => p.status === 'passed').length;
    const failed = this.phases.filter(p => p.status === 'failed').length;
    const skipped = this.phases.filter(p => p.status === 'skipped').length;
    return { passed, failed, skipped, total: this.phases.length };
  }

  /**
   * Get overall test status
   */
  getStatus(): TestStatus {
    return this.phases.some(p => p.status === 'failed') ? 'failed' : 'passed';
  }

  /**
   * Generate the test report object
   */
  private buildReport(): TestReport {
    this.endTime = new Date();
    const stats = this.getStats();

    return {
      testName: this.testName,
      startTime: this.startTime,
      endTime: this.endTime,
      duration: this.endTime.getTime() - this.startTime.getTime(),
      status: this.getStatus(),
      device: this.device || {
        name: 'Unknown',
        udid: 'Unknown',
        platformVersion: 'Unknown',
        deviceType: 'simulator',
      },
      app: this.app || {
        displayName: 'Unknown',
        bundleId: 'Unknown',
        flavor: 'Unknown',
      },
      metadata: this.metadata || {
        phoneNumber: 'Unknown',
        merchantName: 'Unknown',
        shopName: 'Unknown',
      },
      phases: this.phases,
      recordingPath: this.recordingPath || undefined,
      passedCount: stats.passed,
      failedCount: stats.failed,
      skippedCount: stats.skipped,
      totalCount: stats.total,
    };
  }

  /**
   * Generate HTML report and save to disk
   */
  async generateReport(options: ReportOptions = {}): Promise<string> {
    const {
      openOnFailure = true,
      embedScreenshots = true,
      outputDir = REPORTS_DIR,
    } = options;

    // Ensure output directory exists
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    const report = this.buildReport();
    
    const html = this.generateHTML(report, { embedScreenshots });

    // Generate filename with timestamp
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const statusSuffix = report.status === 'passed' ? 'PASS' : 'FAIL';
    const filename = `${this.testName.toLowerCase().replace(/\s+/g, '-')}-${statusSuffix}-${timestamp}.html`;
    const filepath = path.join(outputDir, filename);

    fs.writeFileSync(filepath, html, 'utf-8');
    console.log(`📄 Report saved: ${filepath}`);

    // Open in browser on failure
    if (openOnFailure && report.status === 'failed') {
      this.openInBrowser(filepath);
    }

    return filepath;
  }

  /**
   * Open report in Chrome browser
   */
  private openInBrowser(filepath: string): void {
    try {
      // macOS - open in Chrome
      execSync(`open -a "Google Chrome" "${filepath}"`, { stdio: 'ignore' });
      console.log('🌐 Report opened in Chrome');
    } catch {
      try {
        // Fallback - open with default browser
        execSync(`open "${filepath}"`, { stdio: 'ignore' });
        console.log('🌐 Report opened in default browser');
      } catch (error) {
        console.warn(`⚠️ Could not open report: ${(error as Error).message}`);
      }
    }
  }

  /**
   * Generate HTML string from report
   */
  private generateHTML(
    report: TestReport,
    options: { embedScreenshots?: boolean } = {}
  ): string {
    const { embedScreenshots = true } = options;

    // Process phases to embed screenshots if needed
    const phasesWithScreenshots = report.phases.map(phase => {
      if (embedScreenshots && phase.screenshotPath) {
        phase.screenshotBase64 = getScreenshotBase64FromFile(phase.screenshotPath) || undefined;
      }
      return phase;
    });

    const passRate = report.totalCount > 0 
      ? Math.round((report.passedCount / report.totalCount) * 100) 
      : 0;

    const durationStr = this.formatDuration(report.duration);
    const statusClass = report.status === 'passed' ? 'status-passed' : 'status-failed';
    const statusIcon = report.status === 'passed' ? '✅' : '❌';

    return this.generateHTMLContent(report, phasesWithScreenshots, passRate, durationStr, statusClass, statusIcon);
  }

  /**
   * Generate HTML content
   */
  private generateHTMLContent(
    report: TestReport,
    phasesWithScreenshots: PhaseResult[],
    passRate: number,
    durationStr: string,
    statusClass: string,
    statusIcon: string
  ): string {
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${report.testName} - ${report.status.toUpperCase()}</title>
  <style>
    :root {
      --bg-primary: #1a1a2e;
      --bg-secondary: #16213e;
      --bg-card: #0f3460;
      --text-primary: #eaeaea;
      --text-secondary: #a0a0a0;
      --accent-green: #4ade80;
      --accent-red: #f87171;
      --accent-yellow: #fbbf24;
      --accent-blue: #60a5fa;
      --border-color: #2a2a4a;
    }
    
    * { box-sizing: border-box; margin: 0; padding: 0; }
    
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: var(--bg-primary);
      color: var(--text-primary);
      line-height: 1.6;
      padding: 20px;
    }
    
    .container { max-width: 1200px; margin: 0 auto; }
    
    /* Header */
    .header {
      background: var(--bg-secondary);
      border-radius: 12px;
      padding: 24px;
      margin-bottom: 20px;
      border: 1px solid var(--border-color);
    }
    
    .header-title {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 16px;
    }
    
    .header-title h1 {
      font-size: 24px;
      font-weight: 600;
    }
    
    .status-badge {
      padding: 4px 12px;
      border-radius: 20px;
      font-size: 14px;
      font-weight: 600;
      text-transform: uppercase;
    }
    
    .status-passed { background: var(--accent-green); color: #000; }
    .status-failed { background: var(--accent-red); color: #000; }
    
    /* Stats Grid */
    .stats-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 16px;
      margin-top: 16px;
    }
    
    .stat-card {
      background: var(--bg-card);
      border-radius: 8px;
      padding: 16px;
      text-align: center;
    }
    
    .stat-value {
      font-size: 28px;
      font-weight: 700;
    }
    
    .stat-label {
      font-size: 12px;
      color: var(--text-secondary);
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    
    .stat-passed .stat-value { color: var(--accent-green); }
    .stat-failed .stat-value { color: var(--accent-red); }
    .stat-skipped .stat-value { color: var(--accent-yellow); }
    .stat-duration .stat-value { color: var(--accent-blue); }
    
    /* Info Cards */
    .info-section {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
      gap: 16px;
      margin-bottom: 20px;
    }
    
    .info-card {
      background: var(--bg-secondary);
      border-radius: 12px;
      padding: 20px;
      border: 1px solid var(--border-color);
    }
    
    .info-card h3 {
      font-size: 14px;
      color: var(--text-secondary);
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin-bottom: 12px;
    }
    
    .info-row {
      display: flex;
      justify-content: space-between;
      padding: 8px 0;
      border-bottom: 1px solid var(--border-color);
    }
    
    .info-row:last-child { border-bottom: none; }
    .info-label { color: var(--text-secondary); }
    .info-value { font-weight: 500; }
    
    /* Phases */
    .phases-section {
      background: var(--bg-secondary);
      border-radius: 12px;
      padding: 20px;
      border: 1px solid var(--border-color);
      margin-bottom: 20px;
    }
    
    .phases-section h2 {
      font-size: 18px;
      margin-bottom: 16px;
    }
    
    .phase-item {
      background: var(--bg-card);
      border-radius: 8px;
      margin-bottom: 8px;
      overflow: hidden;
    }
    
    .phase-header {
      display: flex;
      align-items: center;
      padding: 16px;
      cursor: pointer;
      gap: 12px;
    }
    
    .phase-header:hover { background: rgba(255,255,255,0.05); }
    
    .phase-status-icon {
      width: 24px;
      height: 24px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 14px;
    }
    
    .phase-passed .phase-status-icon { background: var(--accent-green); }
    .phase-failed .phase-status-icon { background: var(--accent-red); }
    .phase-skipped .phase-status-icon { background: var(--accent-yellow); }
    
    .phase-name { flex: 1; font-weight: 500; }
    
    .phase-duration {
      color: var(--text-secondary);
      font-size: 14px;
    }
    
    .phase-expand {
      color: var(--text-secondary);
      font-size: 12px;
    }
    
    .phase-details {
      display: none;
      padding: 0 16px 16px;
      border-top: 1px solid var(--border-color);
    }
    
    .phase-item.expanded .phase-details { display: block; }
    .phase-item.expanded .phase-expand { transform: rotate(180deg); }
    
    .phase-error {
      background: rgba(248, 113, 113, 0.1);
      border: 1px solid var(--accent-red);
      border-radius: 8px;
      padding: 12px;
      margin-top: 12px;
      font-family: monospace;
      font-size: 13px;
      white-space: pre-wrap;
      word-break: break-all;
      color: var(--accent-red);
    }
    
    .phase-screenshot {
      margin-top: 12px;
    }
    
    .phase-screenshot img {
      max-width: 100%;
      border-radius: 8px;
      border: 1px solid var(--border-color);
    }
    
    /* Recording */
    .recording-section {
      background: var(--bg-secondary);
      border-radius: 12px;
      padding: 20px;
      border: 1px solid var(--border-color);
    }
    
    .recording-section h2 {
      font-size: 18px;
      margin-bottom: 16px;
    }
    
    .recording-link {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      background: var(--bg-card);
      padding: 12px 20px;
      border-radius: 8px;
      color: var(--accent-blue);
      text-decoration: none;
    }
    
    .recording-link:hover { background: rgba(96, 165, 250, 0.1); }
    
    /* Footer */
    .footer {
      text-align: center;
      padding: 20px;
      color: var(--text-secondary);
      font-size: 12px;
    }
  </style>
</head>
<body>
  <div class="container">
    <!-- Header -->
    <div class="header">
      <div class="header-title">
        <h1>${report.testName}</h1>
        <span class="status-badge ${statusClass}">${statusIcon} ${report.status}</span>
      </div>
      
      <div class="stats-grid">
        <div class="stat-card stat-passed">
          <div class="stat-value">${report.passedCount}</div>
          <div class="stat-label">Passed</div>
        </div>
        <div class="stat-card stat-failed">
          <div class="stat-value">${report.failedCount}</div>
          <div class="stat-label">Failed</div>
        </div>
        <div class="stat-card stat-skipped">
          <div class="stat-value">${report.skippedCount}</div>
          <div class="stat-label">Skipped</div>
        </div>
        <div class="stat-card stat-duration">
          <div class="stat-value">${durationStr}</div>
          <div class="stat-label">Duration</div>
        </div>
        <div class="stat-card">
          <div class="stat-value">${passRate}%</div>
          <div class="stat-label">Pass Rate</div>
        </div>
      </div>
    </div>
    
    <!-- Info Section -->
    <div class="info-section">
      <div class="info-card">
        <h3>📱 Device</h3>
        <div class="info-row">
          <span class="info-label">Name</span>
          <span class="info-value">${report.device.name}</span>
        </div>
        <div class="info-row">
          <span class="info-label">iOS Version</span>
          <span class="info-value">${report.device.platformVersion}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Type</span>
          <span class="info-value">${report.device.deviceType}</span>
        </div>
        <div class="info-row">
          <span class="info-label">UDID</span>
          <span class="info-value" style="font-size: 11px;">${report.device.udid}</span>
        </div>
      </div>
      
      <div class="info-card">
        <h3>📦 Application</h3>
        <div class="info-row">
          <span class="info-label">App</span>
          <span class="info-value">${report.app.displayName}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Bundle ID</span>
          <span class="info-value">${report.app.bundleId}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Flavor</span>
          <span class="info-value">${report.app.flavor}</span>
        </div>
      </div>
      
      <div class="info-card">
        <h3>🧪 Test Data</h3>
        <div class="info-row">
          <span class="info-label">Phone</span>
          <span class="info-value">${report.metadata.phoneNumber}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Merchant</span>
          <span class="info-value">${report.metadata.merchantName}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Shop</span>
          <span class="info-value">${report.metadata.shopName}</span>
        </div>
      </div>
    </div>
    
    <!-- Phases -->
    <div class="phases-section">
      <h2>📋 Test Phases (${report.totalCount})</h2>
      ${phasesWithScreenshots.map((phase, index) => this.generatePhaseHTML(phase, index)).join('')}
    </div>
    
    <!-- Footer -->
    <div class="footer">
      <p>Generated at ${report.endTime?.toLocaleString() || 'Unknown'}</p>
      <p>Lighthouse iOS Test Reporter</p>
    </div>
  </div>
  
  <script>
    // Toggle phase details
    document.querySelectorAll('.phase-header').forEach(header => {
      header.addEventListener('click', () => {
        header.parentElement.classList.toggle('expanded');
      });
    });
    
    // Auto-expand failed phases
    document.querySelectorAll('.phase-failed').forEach(phase => {
      phase.classList.add('expanded');
    });
  </script>
</body>
</html>`;
  }

  /**
   * Generate HTML for a single phase
   */
  private generatePhaseHTML(phase: PhaseResult, index: number): string {
    const statusClass = `phase-${phase.status}`;
    const statusIcon = phase.status === 'passed' ? '✓' : phase.status === 'failed' ? '✗' : '○';
    const durationStr = this.formatDuration(phase.duration);
    const hasDetails = phase.error || phase.screenshotBase64;

    return `
      <div class="phase-item ${statusClass}${hasDetails ? '' : ''}">
        <div class="phase-header">
          <div class="phase-status-icon">${statusIcon}</div>
          <span class="phase-name">Phase ${index + 1}: ${phase.name}</span>
          <span class="phase-duration">${durationStr}</span>
          ${hasDetails ? '<span class="phase-expand">▼</span>' : ''}
        </div>
        ${hasDetails ? `
        <div class="phase-details">
          ${phase.error ? `<div class="phase-error">${this.escapeHtml(phase.error)}</div>` : ''}
          ${phase.screenshotBase64 ? `
          <div class="phase-screenshot">
            <img src="data:image/png;base64,${phase.screenshotBase64}" alt="Screenshot for ${phase.name}" />
          </div>
          ` : ''}
        </div>
        ` : ''}
      </div>
    `;
  }

  /**
   * Format duration in human-readable format
   */
  private formatDuration(ms: number): string {
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
    const minutes = Math.floor(ms / 60000);
    const seconds = Math.floor((ms % 60000) / 1000);
    return `${minutes}m ${seconds}s`;
  }

  /**
   * Escape HTML special characters
   */
  private escapeHtml(text: string): string {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
}

/**
 * Clean old reports (utility for maintenance)
 */
export function cleanOldReports(maxAgeDays: number = 30): void {
  try {
    if (!fs.existsSync(REPORTS_DIR)) {
      return;
    }

    const now = Date.now();
    const maxAgeMs = maxAgeDays * 24 * 60 * 60 * 1000;

    const files = fs.readdirSync(REPORTS_DIR);
    for (const file of files) {
      const filepath = path.join(REPORTS_DIR, file);
      const stats = fs.statSync(filepath);

      if (now - stats.mtimeMs > maxAgeMs) {
        fs.unlinkSync(filepath);
        console.log(`🗑️ Deleted old report: ${file}`);
      }
    }
  } catch (error) {
    console.error(`⚠️ Failed to clean old reports: ${(error as Error).message}`);
  }
}

export default TestReporter;
