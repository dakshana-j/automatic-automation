/**
 * Warning Tracker - Collects and reports all warnings during test execution
 */

export interface WarningDetail {
  timestamp: string;
  phase: string;
  type: 'ELEMENT_NOT_FOUND' | 'VALIDATION_FAILED' | 'TIMEOUT' | 'UI_STATE_ISSUE' | 'CONFIG_MISSING';
  element?: string;
  context: string;
  impact: string;
  error?: string;
  fallbackAction?: string;
}

class WarningTrackerClass {
  private warnings: WarningDetail[] = [];
  private currentPhase: string = 'INITIALIZATION';

  setPhase(phase: string) {
    this.currentPhase = phase;
  }

  addWarning(warning: Omit<WarningDetail, 'timestamp' | 'phase'>) {
    this.warnings.push({
      ...warning,
      timestamp: new Date().toISOString(),
      phase: this.currentPhase,
    });
  }

  getWarnings(): WarningDetail[] {
    return [...this.warnings];
  }

  getWarningCount(): number {
    return this.warnings.length;
  }

  getWarningsByPhase(phase: string): WarningDetail[] {
    return this.warnings.filter((w) => w.phase === phase);
  }

  getWarningsByType(type: WarningDetail['type']): WarningDetail[] {
    return this.warnings.filter((w) => w.type === type);
  }

  clear() {
    this.warnings = [];
    this.currentPhase = 'INITIALIZATION';
  }

  printSummary() {
    console.log('\n' + '='.repeat(80));
    console.log('⚠️  WARNING SUMMARY REPORT');
    console.log('='.repeat(80));

    if (this.warnings.length === 0) {
      console.log('✅ No warnings detected - All validations passed!');
      console.log('='.repeat(80) + '\n');
      return;
    }

    for (const warning of this.warnings) {
      console.log(`- [${warning.timestamp}] [${warning.phase}] [${warning.type}]`);
      console.log(`    Element: ${warning.element || 'N/A'}`);
      console.log(`    Context: ${warning.context}`);
      console.log(`    Impact: ${warning.impact}`);
      if (warning.error) console.log(`    Error: ${warning.error}`);
      if (warning.fallbackAction) console.log(`    Fallback: ${warning.fallbackAction}`);
      console.log('');
    }
    console.log('='.repeat(80) + '\n');
  }
}

export const WarningTracker = new WarningTrackerClass();
