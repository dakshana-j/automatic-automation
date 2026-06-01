import { spawn } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';

dotenv.config({ path: path.resolve(process.cwd(), 'tests/.env') });

/**
 * Serial Test Runner
 * Orchestrates Playwright tests in a specific order
 */

interface TestResult {
  name: string;
  success: boolean;
  duration: number;
  error?: string;
  output: string[];
}

class SerialTestRunner {
  private results: TestResult[] = [];
  private startTime: number = 0;

  private async runCommand(
    command: string,
    args: string[],
    name: string,
    workingDirectory?: string
  ): Promise<TestResult> {
    console.log(`\n${'='.repeat(60)}`);
    console.log(`🚀 Running: ${name}`);
    console.log(`${'='.repeat(60)}\n`);

    const startTime = Date.now();
    const output: string[] = [];
    let testSuccess = false;

    return new Promise((resolve) => {
      const child = spawn(command, args, {
        cwd: workingDirectory || process.cwd(),
        stdio: 'inherit',
        shell: true,
        env: { ...process.env, FORCE_COLOR: '1' }
      });

      child.on('close', (code) => {
        const duration = Date.now() - startTime;
        testSuccess = code === 0;

        const result: TestResult = {
          name,
          success: testSuccess,
          duration,
          output, // captured only if using pipe, but here using inherit to see live logs
          error:
            code !== 0 ? `Command failed with exit code ${code}` : undefined
        };

        console.log(`\n${testSuccess ? '✅' : '❌'} ${name} completed (${duration}ms)`);
        resolve(result);
      });

      child.on('error', (error) => {
        const duration = Date.now() - startTime;
        console.error(`\n❌ Failed to run ${name}:`, error);
        resolve({
          name,
          success: false,
          duration,
          error: error.message,
          output
        });
      });
    });
  }

  private async runPlaywrightSpec(specName: string, project = 'android'): Promise<TestResult> {
    return this.runCommand(
      'npx',
      ['playwright', 'test', `tests/e2e/${specName}`, `--project=${project}`, '--config=playwright.config.ts'],
      `Spec: ${specName}`
    );
  }

  private generateSummaryReport(): void {
    console.log(`\n\n${'='.repeat(60)}`);
    console.log('📊 SERIAL TEST EXECUTION SUMMARY');
    console.log(`${'='.repeat(60)}\n`);

    let totalDuration = 0;
    let passedTests = 0;
    let failedTests = 0;

    for (const result of this.results) {
      const status = result.success ? '✅ PASS' : '❌ FAIL';
      const duration = (result.duration / 1000).toFixed(2);
      console.log(`${status} | ${result.name} (${duration}s)`);
      if (result.error) console.log(`      Error: ${result.error}`);

      totalDuration += result.duration;
      if (result.success) passedTests++;
      else failedTests++;
    }

    console.log(`\n${'─'.repeat(60)}`);
    console.log(`Total Tests: ${this.results.length}`);
    console.log(`✅ Passed: ${passedTests}`);
    console.log(`❌ Failed: ${failedTests}`);
    console.log(`⏱️  Total Duration: ${(totalDuration / 1000).toFixed(2)}s`);
    console.log(`${'='.repeat(60)}\n`);
  }

  async run(): Promise<boolean> {
    console.log('\n╔════════════════════════════════════════════════════════════╗');
    console.log('║   RUNNING SERIAL TEST SEQUENCE (Playwright Android)        ║');
    console.log('╚════════════════════════════════════════════════════════════╝');

    // Validate required environment variables before running tests
    const { validateRequiredEnvVars, printEnvConfig } = await import('../utils/env-validation');
    try {
      validateRequiredEnvVars();
      printEnvConfig();
    } catch (error) {
      console.error(error);
      console.error('\n❌ Environment validation failed. Please configure tests/.env file.');
      return false;
    }

    // Check if fresh install should only run for first test
    const originalFreshInstall = process.env.FRESH_INSTALL_APP;
    const freshInstallFirstOnly = originalFreshInstall?.toLowerCase() === 'first';
    
    if (freshInstallFirstOnly) {
      console.log('\n📝 Fresh Install Mode: First test only');
      console.log('   - First test will have fresh app installation');
      console.log('   - Subsequent tests will reuse installed app\n');
    }

    this.startTime = Date.now();

    const sequence = [
      'app-install-test.spec.ts', // FIRST: Fresh install + verify demo mode
      'demo-mode-ui-test.spec.ts',
      'login-test.spec.ts',
      'sidebar-test.spec.ts',
      'home-screen-test.spec.ts',
      'chat-history-test.spec.ts',
      // Group "Data Source and others"
      'data-sources-test.spec.ts',
      'voice-mode-test.spec.ts',
      'juspay-merchant-test.spec.ts',
      'new-user-login-flow.spec.ts',
      'visual-regression-test.spec.ts',
      'logout-test.spec.ts' // Last
    ];

    try {
      for (let i = 0; i < sequence.length; i++) {
        const spec = sequence[i];
        const isFirstTest = i === 0;
        
        // Set FRESH_INSTALL_APP for this test
        if (freshInstallFirstOnly) {
          process.env.FRESH_INSTALL_APP = isFirstTest ? 'true' : 'false';
        }
        
        const result = await this.runPlaywrightSpec(spec);
        this.results.push(result);
      }

      // Restore original value
      if (freshInstallFirstOnly) {
        process.env.FRESH_INSTALL_APP = originalFreshInstall;
      }

      this.generateSummaryReport();
      return this.results.every((r) => r.success);
    } catch (error) {
      console.error('\n❌ Execution failed:', error);
      
      // Restore original value on error
      if (freshInstallFirstOnly) {
        process.env.FRESH_INSTALL_APP = originalFreshInstall;
      }
      
      this.generateSummaryReport();
      return false;
    }
  }
}

const runner = new SerialTestRunner();
runner.run().then((success) => {
  process.exit(success ? 0 : 1);
});
