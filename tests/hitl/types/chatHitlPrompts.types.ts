

export type HITLState = 'active' | 'completed' | 'none';

export type ChatHitlPromptTestCase = {
  id: string;
  name?: string;
  prompt: string;
  intent: string;
  expectedElements: string[];
  sampleResponse?: string;
  category?: string;
  isAction: boolean;
  actionType?: string;
  expectedActionBehavior?: 'follow-up-question' | 'confirmation' | 'form-display';
};

export type ResponseAnalysis = {
  alreadyExists: boolean;
  actionCompleted: boolean;
  needsMoreInfo: boolean;
  cannotPerform: boolean;
  reason: string;
};

export type FollowUpAnalysis = {
  isFollowUp: boolean;
  questionType: 'page-selection' | 'confirmation' | 'value-input' | 'adjustment' | 'unknown';
  extractedOptions: string[];
  suggestedResponse: string;
};

export type ChatHitlPromptTestResult = {
  promptId: string;
  prompt: string;
  intent: string;
  expectedElements: string[];
  actualResponse: string;
  passed: boolean;
  matchedElements: string[];
  missedElements: string[];
  score: number;
  actionCompleted: boolean;
  hitlWidgetAppeared: boolean;
  followUpCount: number;
  errorMessage?: string;
  failureReason?: string;
};

export type HITLWidgetState = {
  isVisible: boolean;
  hasConfirmButton: boolean;
  hasCancelButton: boolean;
  actionDescription: string | null;
};
