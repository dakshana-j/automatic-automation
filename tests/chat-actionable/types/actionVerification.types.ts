/**
 * Action Verification Types
 * 
 * Types for cross-platform verification testing (App → Dashboard)
 */

export type ActionType = 
  | 'create_offer'
  | 'create_banner'
  | 'enable_cod'
  | 'disable_cod'
  | 'update_store_timing';

export type VerificationStatus = 'pending' | 'verified' | 'failed';

export type DashboardSection = 
  | 'offers'
  | 'banners'
  | 'cod_settings'
  | 'store_settings'
  | 'shop_configuration'
  | 'cod_configuration'
  | 'token_advance';

export type ActionTestCase = {
  id: string;
  name: string;
  description: string;
  actionType: ActionType;
  appPrompt: string;
  expectedHITL: boolean;
  dashboardSection: DashboardSection;
  verificationCriteria: VerificationCriteria;
};

export type VerificationCriteria = {
  elementSelector: string;
  expectedText?: string;
  expectedValue?: string;
  expectedStatus?: 'active' | 'paused' | 'expired';
  shouldExist: boolean;
  configKey?: string; // For shop_configuration JSON verification
  // COD charge verification fields
  codCharge?: {
    minOrderPrice?: string;
    maxOrderPrice?: string;
    rateType?: 'AMOUNT' | 'PERCENTAGE';
    surchargeAmount?: string;
  };
  // Token advance rules verification fields
  tokenAdvanceRules?: {
    minOrderPrice?: string;
    maxOrderPrice?: string;
    rateType?: 'AMOUNT' | 'PERCENTAGE';
    partialAmount?: string;
  };
};

export type DashboardCredentials = {
  email: string;
  password: string;
  // TOTP is manual entry - user enters from authenticator app
};

export type TestResult = {
  testCaseId: string;
  appActionSuccess: boolean;
  hitlConfirmationId: string | null;
  dashboardVerified: boolean;
  verificationDetails: string;
  duration: number;
};

export type DashboardLoginState = {
  isLoggedIn: boolean;
  requiresTOTP: boolean;
};
