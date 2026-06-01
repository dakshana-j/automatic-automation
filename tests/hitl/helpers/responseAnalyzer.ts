

import type { ResponseAnalysis } from '../types/chatHitlPrompts.types';

export function analyzeAIResponse(response: string): ResponseAnalysis {
  const responseLower = response.toLowerCase();

  const result: ResponseAnalysis = {
    alreadyExists: false,
    actionCompleted: false,
    needsMoreInfo: false,
    cannotPerform: false,
    reason: ''
  };

  // Already exists keywords
  const alreadyExistsKeywords = ['already', 'currently', 'your current', "there's a", 'there is a'];
  const hasAlreadyExistsKeyword = alreadyExistsKeywords.some((kw) => responseLower.includes(kw));

  // Completion indicators
  const completionIndicators = [
    'is set up',
    'is set',
    'is live',
    'will be live',
    'is ready',
    'is active',
    'all done',
    'has been created',
    'has been added',
    'has been set',
    'has been enabled',
    'has been updated',
    'has been configured',
    'has been disabled',
    'successfully',
    "i've created",
    "i've added",
    "i've set",
    "i've set up",
    "i've enabled",
    "i've configured",
    "i've disabled",
    'will run from',
    'will run automatically',
    'will auto-apply',
    'works automatically',
    'no coupon needed',
    'no code needed',
    'discount will be',
    'offer is set up'
  ];
  const hasCompletionIndicator = completionIndicators.some((ind) => responseLower.includes(ind));

  // Cannot perform indicators
  const cannotPerformIndicators = [
    'no payment gateway',
    'no gateway',
    'not available',
    "isn't available",
    'is not available',
    'cannot be',
    "can't be",
    'not possible',
    "isn't possible",
    'no active',
    'nothing to',
    "don't have",
    'do not have',
    "doesn't exist",
    'does not exist',
    'not found',
    'no such',
    "isn't enabled",
    'is not enabled',
    "isn't configured",
    'is not configured',
    'no need to',
    'no action needed',
    'no changes needed',
    'nothing needs to be'
  ];
  const hasCannotPerformIndicator = cannotPerformIndicators.some((ind) =>
    responseLower.includes(ind)
  );

  const hasQuestionMark = responseLower.includes('?');

  // Required question phrases (needs user confirmation/input)
  const requiredQuestionPhrases = [
    'are you sure',
    'just confirming',
    'just to confirm',
    'should i proceed',
    'shall i proceed',
    'should i go ahead',
    'shall i go ahead',
    'want me to proceed',
    'want me to create',
    'would you like me to',
    'would you like this',
    'would you like to',
    'do you confirm',
    'is this correct',
    'correct?',
    'do you want',
    'or do you want',
    'for all customers',
    'only to',
    'which page',
    'what percentage',
    'what discount',
    'what text',
    'what color',
    'login page or',
    'payment page or',
    'checkout page or'
  ];

  // Optional question phrases (don't require response)
  const optionalQuestionPhrases = [
    'want a quick look',
    'want to see',
    'want to announce',
    'want to add',
    'want to create',
    'need anything else',
    'shall i show',
    'would you like to see',
    'would you like to add',
    'need help with',
    'anything else',
    'can i help'
  ];

  const hasRequiredQuestion = requiredQuestionPhrases.some((p) => responseLower.includes(p));
  const hasOptionalQuestion = optionalQuestionPhrases.some((p) => responseLower.includes(p));
  const asksToUpdate = /want to (update|change|modify|edit)/i.test(responseLower);

  // Priority 1: Cannot perform
  if (hasCannotPerformIndicator) {
    result.cannotPerform = true;
    result.reason = 'Action cannot be performed (not available/not configured)';
    return result;
  }

  // Priority 2: Completed with optional question
  if (hasCompletionIndicator && hasQuestionMark && hasOptionalQuestion) {
    result.actionCompleted = true;
    result.reason = 'Response indicates new action was completed (has optional follow-up question)';
    return result;
  }

  // Priority 3: Completed without question
  if (hasCompletionIndicator && !hasQuestionMark) {
    result.actionCompleted = true;
    result.reason = 'Response indicates new action was completed';
    return result;
  }

  // Priority 4: Needs more info (required question)
  if (hasQuestionMark && hasRequiredQuestion) {
    result.needsMoreInfo = true;
    result.reason = 'AI is asking for confirmation or more information';
    return result;
  }

  // Priority 5: Already exists (no question)
  if ((hasAlreadyExistsKeyword || asksToUpdate) && !hasQuestionMark) {
    result.alreadyExists = true;
    result.reason = 'Response indicates item already exists (no question asked)';
    return result;
  }

  // Priority 6: Already exists with optional suggestion
  if ((hasAlreadyExistsKeyword || asksToUpdate) && hasQuestionMark && hasOptionalQuestion) {
    result.alreadyExists = true;
    result.reason = 'Item already exists (optional suggestion to modify)';
    return result;
  }

  // Priority 7: Generic question
  if (hasQuestionMark) {
    result.needsMoreInfo = true;
    result.reason = 'Response contains a question';
    return result;
  }

  result.reason = 'Unable to determine action status from response';
  return result;
}

export function checkResponseForCompletion(response: string): boolean {
  const responseLower = response.toLowerCase();

  const strongCompletionPatterns = [
    'all done',
    'is live',
    'is now live',
    'has been created',
    'has been added',
    'has been updated',
    'has been enabled',
    'has been configured',
    'has been set',
    'successfully created',
    'successfully added',
    'successfully updated',
    'successfully enabled',
    'successfully set',
    'offer is active',
    'sale is active',
    'banner is active',
    'discount is active',
    'coupon is active',
    "i've created",
    "i've added",
    "i've set up",
    "i've enabled",
    "i've configured",
    'your sale is',
    'your offer is',
    'your banner is',
    'your discount is',
    'your coupon is',
    'the offer has been',
    'the sale has been',
    'the banner has been',
    'the discount has been'
  ];

  for (const pattern of strongCompletionPatterns) {
    if (responseLower.includes(pattern)) {
      return true;
    }
  }

  return false;
}
