/**
 * Environment Variable Validation
 *
 * Validates required environment variables are set before tests run.
 * Fails fast with clear error messages if required vars are missing.
 */

export const ENV_VARS = {
  // Core (Required for most tests)
  TEST_PHONE_NUMBER: {
    required: true,
    description: 'Phone number for login testing (10-digit Indian mobile)',
    example: '9876543210',
  },
  TEST_NEW_USER_PHONE_NUMBER: {
    required: false,
    description: 'Phone number for new non-juspay user tests',
    example: '9123456780',
  },
  TEST_OTP: {
    required: true,
    description: 'OTP for login testing',
    example: '1234',
  },
  AUTO_OTP: {
    required: true,
    description: 'Enable automatic OTP entry (true/false)',
    example: 'false',
  },
  PLATFORM: {
    required: true,
    description: 'Target platform (android or ios)',
    example: 'android',
  },
  APP_FLAVOR: {
    required: false,
    description: 'App flavor to test',
    example: 'beta',
    default: 'beta',
  },
  FRESH_INSTALL_APP: {
    required: false,
    description: 'Uninstall and reinstall app before tests (false/true/first)',
    example: 'first',
    default: 'false',
  },

  // Portal URLs
  PORTAL_URL_BETA: {
    required: false,
    description: 'Beta portal URL',
    example: 'https://portal.beta.breeze.in',
  },
  PORTAL_URL_PROD: {
    required: false,
    description: 'Production portal URL',
    example: 'https://portal.breeze.in',
  },
  PORTAL_URL_LOCAL: {
    required: false,
    description: 'Local portal URL',
    example: 'http://localhost:5173',
  },

  // Merchant / Shop
  TEST_MERCHANT_BETA: { required: false, description: 'Beta merchant ID', example: 'installbzplugin' },
  TEST_MERCHANT_PROD: { required: false, description: 'Prod merchant ID', example: 'installbzplugin' },
  TEST_MERCHANT_LOCAL: { required: false, description: 'Local merchant ID', example: 'installbzplugin' },
  TEST_SHOP_BETA: { required: false, description: 'Beta shop name', example: 'allow plugin shop' },
  TEST_SHOP_PROD: { required: false, description: 'Prod shop name', example: 'allow plugin shop' },
  TEST_SHOP_LOCAL: { required: false, description: 'Local shop name', example: 'allow plugin shop' },
  TEST_SHOP_ID_BETA: { required: false, description: 'Beta shop ULID', example: '01HV...' },
  TEST_SHOP_ID_PROD: { required: false, description: 'Prod shop ULID', example: '01HV...' },
  TEST_SHOP_ID_LOCAL: { required: false, description: 'Local shop ULID', example: '01HV...' },

  // Google Data Source
  TEST_GOOGLE_ACCOUNT_NAME: {
    required: false,
    description: 'Google account display name for OAuth verification',
    example: 'Rajarshi Pal',
  },
  TEST_GOOGLE_ACCOUNT_EMAIL: {
    required: false,
    description: 'Google account email for OAuth verification',
    example: 'user@example.com',
  },

  // Shopify Data Source
  TEST_SHOPIFY_SHOP_NAME: {
    required: false,
    description: 'Shopify store URL',
    example: 'my-store.myshopify.com',
  },
  TEST_SHOPIFY_TOTP_SECRET: {
    required: false,
    description: 'Shopify TOTP secret for 2FA',
    example: 'BASE32SECRET',
  },

  // Meta Data Source
  TEST_META_EMAIL: { required: false, description: 'Facebook email for Meta OAuth', example: 'user@example.com' },
  TEST_META_PASSWORD: { required: false, description: 'Facebook password for Meta OAuth', example: '********' },

  // Juspay Data Source
  TEST_JUSPAY_ACCOUNT_NAME: { required: false, description: 'Juspay account name', example: 'Nafisha Simran' },
  TEST_JUSPAY_MERCHANT_ID: { required: false, description: 'Juspay merchant ID', example: 'installbzplugin' },

  // AI
  GOOGLE_AI_API_KEY: { required: false, description: 'Google AI API key for LLM evaluation', example: 'AIza...' },

  // Visual Regression
  UPDATE_BASELINES: {
    required: false,
    description: 'Capture new baselines instead of comparing (true/false)',
    example: 'false',
    default: 'false',
  },

  // iOS-specific
  DEVICE_TYPE: { required: false, description: 'iOS device type (real or simulator)', example: 'simulator' },
  REAL_DEVICE_UDID: { required: false, description: 'iOS real device UDID (or "auto")', example: 'auto' },
  SIMULATOR_NAME: { required: false, description: 'iOS Simulator name', example: 'iPhone 16 Pro' },
  SIMULATOR_VERSION: { required: false, description: 'iOS Simulator iOS version', example: '18.2' },
  SIMULATOR_UDID: { required: false, description: 'iOS Simulator UDID', example: '...' },
  APPIUM_HOST: { required: false, description: 'Appium server host', example: '127.0.0.1' },
  APPIUM_PORT: { required: false, description: 'Appium server port', example: '4723' },
  XCODE_ORG_ID: { required: false, description: 'Xcode team ID for real device signing', example: 'ABC123XYZ' },

  // Android-specific
  ADB_HOST: { required: false, description: 'ADB host (for remote emulator)', example: '127.0.0.1' },
  ADB_PORT: { required: false, description: 'ADB port', example: '5037' },

  // Repo paths
  ANDROID_REPO_PATH: { required: false, description: 'Path to lighthouse-android repo', example: '../lighthouse-android' },
  IOS_REPO_PATH: { required: false, description: 'Path to lighthouse-ios repo', example: '../lighthouse-ios' },
} as const;

type EnvVarName = keyof typeof ENV_VARS;

/**
 * Get an environment variable value
 * @throws Error if required variable is not set
 */
export function getEnvVar(name: EnvVarName, throwIfMissing = true): string | undefined {
  const value = process.env[name];
  const config = ENV_VARS[name];

  if (!value && config.required && throwIfMissing) {
    throw new Error(
      `❌ Required environment variable ${name} is not set!\n` +
        `   Description: ${config.description}\n` +
        `   Example: ${name}=${config.example}\n` +
        `   Set it in tests/.env file`
    );
  }

  return value || (config as any).default;
}

/**
 * Require an environment variable (fails if not set)
 */
export function requireEnvVar(name: EnvVarName): string {
  const value = getEnvVar(name, true);
  if (!value) throw new Error(`❌ Required environment variable ${name} is not set!`);
  return value;
}

/**
 * Validate all required environment variables — call this at test setup to fail fast.
 */
export function validateRequiredEnvVars(): void {
  console.log('🔍 Validating environment variables...');

  const missing: string[] = [];
  for (const [name, config] of Object.entries(ENV_VARS)) {
    if (config.required && !process.env[name]) {
      missing.push(`  - ${name}: ${config.description}`);
    }
  }

  if (missing.length > 0) {
    throw new Error(
      `❌ Missing required environment variables:\n${missing.join('\n')}\n\n` +
        `Please set these in tests/.env file. See .env.example for reference.`
    );
  }

  console.log('✅ All required environment variables are set');
}

/**
 * Print all configured environment variables (for debugging)
 */
export function printEnvConfig(): void {
  console.log('\n📋 Environment Configuration:');
  for (const [name, config] of Object.entries(ENV_VARS)) {
    const value = process.env[name];
    const status = value ? '✅' : (config.required ? '❌' : '⚪');
    const displayValue = value
      ? (name.includes('PASSWORD') || name.includes('SECRET') || name.includes('KEY')
          ? '********'
          : value)
      : (config as any).default || 'not set';
    console.log(`  ${status} ${name}: ${displayValue}`);
  }
  console.log('');
}
