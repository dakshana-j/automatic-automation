/**
 * TOTP Helper
 * 
 * Generates TOTP codes for dashboard authentication.
 * Uses the otpauth library to generate time-based one-time passwords.
 */

import { TOTP } from 'otpauth';

export type TOTPResult = {
  success: boolean;
  code?: string;
  error?: string;
};

/**
 * Generate TOTP code from a base32 secret
 */
export function generateTOTP(secret: string): TOTPResult {
  try {
    if (!secret) {
      return {
        success: false,
        error: 'TOTP secret is empty or undefined'
      };
    }

    // Validate base32 format (basic check)
    if (!/^[A-Z2-7]+=*$/i.test(secret)) {
      return {
        success: false,
        error: 'Invalid TOTP secret format. Expected base32 encoded string.'
      };
    }

    // Create TOTP instance
    const totp = new TOTP({
      issuer: 'Juspay',
      label: 'Dashboard',
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
      secret: secret
    });

    // Generate current TOTP code
    const code = totp.generate();

    return {
      success: true,
      code: code
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return {
      success: false,
      error: `Failed to generate TOTP: ${errorMessage}`
    };
  }
}

/**
 * Generate TOTP for dashboard login using environment variable
 */
export function generateDashboardTOTP(): TOTPResult {
  const secret = process.env.DASHBOARD_TOTP_SECRET;

  if (!secret) {
    return {
      success: false,
      error: 'DASHBOARD_TOTP_SECRET environment variable is not set.'
    };
  }

  return generateTOTP(secret);
}

/**
 * Validate if a TOTP secret is valid
 */
export function validateTOTPSecret(secret: string): boolean {
  const result = generateTOTP(secret);
  return result.success;
}
