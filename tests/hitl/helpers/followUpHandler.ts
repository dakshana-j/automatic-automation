/**
 * Follow-Up Handler Helper
 * 
 * Follow-up question detection and auto-response generation for HITL testing.
 * Detects question types and generates appropriate automated responses.
 */

import type { ChatHitlPromptTestCase, FollowUpAnalysis } from '../types/chatHitlPrompts.types';
import { checkResponseForCompletion } from './responseAnalyzer';

// ============================================
// GENERATE FOLLOW-UP RESPONSE
// ============================================

/**
 * Generates follow-up response based on AI question and context
 */
export function generateFollowUpResponse(
  aiQuestion: string,
  originalPrompt: string,
  questionType: string
): string {
  const questionLower = aiQuestion.toLowerCase();
  const promptLower = originalPrompt.toLowerCase();

  // Extract values from original prompt
  const extractedValues = {
    percentage: originalPrompt.match(/(\d+)\s*%/)?.[1],
    amount: originalPrompt.match(/(\d+)\s*(rupees|rs|₹|dollars|\$)/i)?.[1],
    currency: originalPrompt.match(/(rupees|rs|₹|dollars|\$)/i)?.[1] || 'rupees',
    hasLogin: promptLower.includes('login'),
    hasCheckout: promptLower.includes('checkout') || promptLower.includes('payment'),
    hasBanner: promptLower.includes('banner'),
    hasOffer:
      promptLower.includes('offer') ||
      promptLower.includes('sale') ||
      promptLower.includes('discount'),
    hasCod: promptLower.includes('cod') || promptLower.includes('cash on delivery')
  };

  switch (questionType) {
    case 'page-selection':
      if (extractedValues.hasLogin && !extractedValues.hasCheckout) {
        return 'Login page only';
      } else if (extractedValues.hasCheckout && !extractedValues.hasLogin) {
        return 'Payment page only';
      } else if (questionLower.includes('both')) {
        return 'Both pages';
      }
      return extractedValues.hasBanner ? 'Payment page only' : 'Both pages';

    case 'percentage':
    case 'discount':
      if (extractedValues.percentage) {
        return `${extractedValues.percentage} percent`;
      }
      return '20 percent';

    case 'amount':
      if (extractedValues.amount) {
        return `${extractedValues.amount} ${extractedValues.currency}`;
      }
      return '100 rupees';

    case 'date':
      return 'Start today and run for a week';

    case 'order-value':
      if (questionLower.includes('minimum order')) {
        return 'No minimum order value required';
      }
      if (questionLower.includes('maximum discount')) {
        return 'No maximum cap needed';
      }
      return 'No minimum or maximum restrictions';

    case 'confirmation':
      if (
        questionLower.includes('proceed') ||
        questionLower.includes('go ahead') ||
        questionLower.includes('create') ||
        questionLower.includes('add') ||
        questionLower.includes('set') ||
        questionLower.includes('delete') ||
        questionLower.includes('remove') ||
        questionLower.includes('configure')
      ) {
        return 'Yes';
      }
      if (questionLower.includes('correct')) {
        return 'Yes, that is correct';
      }
      return 'Yes';

    default:
      return 'Yes, proceed with the default';
  }
}

// ============================================
// ANALYZE FOLLOW-UP QUESTION
// ============================================

/**
 * Analyzes AI response to detect if it's asking a follow-up question
 * and determines the question type for appropriate response generation.
 */
export function analyzeFollowUpQuestion(
  response: string,
  testCase: ChatHitlPromptTestCase
): FollowUpAnalysis {
  const responseLower = response.toLowerCase();
  const result: FollowUpAnalysis = {
    isFollowUp: false,
    questionType: 'unknown',
    extractedOptions: [],
    suggestedResponse: ''
  };

  // Explicit confirmation patterns (type YES/CONFIRM) - check FIRST before completion check
  // This ensures we don't skip confirmation questions that also contain completion-like language
  const explicitConfirmPatterns = [
    'type yes',
    'type confirm',
    'say yes',
    'say confirm',
    'just say yes',
    'just say "yes"',
    "just say 'yes'",
    'reply yes',
    'reply confirm',
    'respond yes',
    'respond with yes',
    'respond with confirm',
    'enter yes',
    'enter confirm',
    'write yes',
    'write confirm',
    'say "yes"',
    'say "confirm"',
    "say 'yes'",
    "say 'confirm'",
    '"yes" or "confirm"',
    // Generic "shall i proceed" - catches all variations
    'shall i proceed',
    'should i proceed',
    'may i proceed',
    'can i proceed',
    'shall i create',
    'should i create',
    'may i create',
    'can i create',
    'shall i add',
    'should i add',
    'may i add',
    'can i add',
    'shall i go ahead',
    'should i go ahead',
    'may i go ahead',
    'can i go ahead',
    'shall i set',
    'should i set',
    'shall i configure',
    'should i configure',
    'shall i update',
    'should i update',
    'shall i delete',
    'should i delete',
    'shall i remove',
    'should i remove',
    'shall i enable',
    'should i enable',
    'shall i disable',
    'should i disable',
    // "Want me to" patterns
    'want me to proceed',
    'want me to create',
    'want me to add',
    'want me to go ahead',
    'want me to set',
    'want me to configure',
    'want me to update',
    'want me to delete',
    'want me to remove',
    'want me to enable',
    'want me to disable',
    // "Would you like" patterns
    'would you like me to proceed',
    'would you like me to create',
    'would you like me to add',
    'would you like me to go ahead',
    'would you like me to set',
    'would you like me to configure',
    'would you like me to enable',
    'would you like me to disable',
    'would you like to proceed',
    'would you like to continue',
    // Catch-all: "would you like" followed by anything with "?" 
    'like me to proceed with',
    'like to proceed with',
    // "Do you want" patterns  
    'do you want me to proceed',
    'do you want me to create',
    'do you want me to add',
    'do you want me to go ahead',
    'do you want me to set',
    'do you want me to configure',
    'do you want me to enable',
    // Confirmation questions
    'does this look correct',
    'does that look correct',
    'is this correct',
    'is that correct',
    'look correct?',
    'sound correct?',
    'sound good?',
    'look good?',
    'confirm to proceed',
    'ready to proceed',
    // "Proceed with" patterns - common LLM phrasing
    'proceed with creating',
    'proceed with setting',
    'proceed with enabling',
    'proceed with configuring',
    'proceed with these',
    'proceed with this',
    // Token advance / partial payment specific patterns
    'proceed with these rules',
    'proceed with these settings',
    'proceed with this configuration',
    'set up these rules',
    'create these rules',
    'enable these rules',
    'configure these rules',
    // Legacy patterns
    'do you confirm and want me to create',
    'want me to set it up',
    "i'll set it up immediately",
    'set this up',
    'set these up',
    // Question mark patterns (generic)
    'proceed?',
    'go ahead?',
    'correct?',
    'confirm?'
  ];

  const hasExplicitConfirmRequest = explicitConfirmPatterns.some((p) => responseLower.includes(p));
  
  // Debug: Log what we're checking
  console.log(`   🔍 DEBUG: Checking response for follow-up patterns...`);
  console.log(`   🔍 DEBUG: Response (first 300 chars): "${responseLower.substring(0, 300)}"`);
  
  if (hasExplicitConfirmRequest) {
    const matchedPattern = explicitConfirmPatterns.find((p) => responseLower.includes(p));
    result.isFollowUp = true;
    result.questionType = 'confirmation';
    result.suggestedResponse = 'Yes';
    console.log(`   ✅ Detected EXPLICIT confirmation request - matched: "${matchedPattern}"`);
    return result;
  }
  
  console.log(`   🔍 DEBUG: No explicit confirmation pattern matched`);

  // Skip if action is already completed (only AFTER checking for explicit confirmation questions)
  if (checkResponseForCompletion(response)) {
    console.log(`   ℹ️ Response indicates action completed - not treating as follow-up`);
    return result;
  }

  // "Anything else to adjust" patterns - respond with "No, just create/proceed"
  const adjustmentPatterns = [
    'anything else you\'d like me to adjust',
    'anything else you\'d like to adjust',
    'anything else to adjust',
    'any other changes',
    'any other adjustments',
    'make any changes',
    'make any adjustments',
    'want to make any changes',
    'want to adjust anything',
    'like to change anything',
    'modify anything'
  ];

  for (const pattern of adjustmentPatterns) {
    if (responseLower.includes(pattern)) {
      result.isFollowUp = true;
      result.questionType = 'adjustment';
      result.suggestedResponse = 'No, just create';
      console.log(`   ✅ Detected adjustment question - responding with "No, just create"`);
      return result;
    }
  }

  // Optional suggestion patterns - don't require response (post-action suggestions)
  const optionalSuggestionPatterns = [
    'would you also like',
    'do you also want',
    'want me to also',
    'shall i also',
    'want to announce',
    'want to add a banner for this',
    'check analytics',
    'check active offers',
    'anything else i can help',
    'anything else you need',
    'help you with anything else',
    'what else can i help',
    'is there anything else i can',
    'need help with anything else'
  ];

  for (const pattern of optionalSuggestionPatterns) {
    if (responseLower.includes(pattern)) {
      console.log(`   ℹ️ Detected optional suggestion - not a required follow-up`);
      return result;
    }
  }

  // Page selection detection
  if (
    responseLower.includes('login') &&
    (responseLower.includes('payment') || responseLower.includes('checkout'))
  ) {
    result.isFollowUp = true;
    result.questionType = 'page-selection';
    result.suggestedResponse = generateFollowUpResponse(
      response,
      testCase.prompt,
      'page-selection'
    );
    console.log(`   ✅ Detected REQUIRED follow-up: page selection`);
    return result;
  }

  // Required value patterns
  const requiredValuePatterns = [
    { pattern: 'what percentage', type: 'percentage' },
    { pattern: 'what discount', type: 'discount' },
    { pattern: 'what amount', type: 'amount' },
    { pattern: 'how much', type: 'amount' },
    { pattern: 'when should', type: 'date' },
    { pattern: 'start and end', type: 'date' },
    { pattern: 'what text', type: 'text' },
    { pattern: 'what message', type: 'text' }
  ];

  // Minimum order value questions
  const asksAboutMinOrder =
    responseLower.includes('what minimum order') ||
    responseLower.includes('what is the minimum order') ||
    responseLower.includes('minimum order value?') ||
    responseLower.includes('set a minimum order?') ||
    responseLower.includes('would you like to set a minimum') ||
    responseLower.includes('any minimum order requirement');

  if (asksAboutMinOrder && !hasExplicitConfirmRequest) {
    result.isFollowUp = true;
    result.questionType = 'value-input';
    result.suggestedResponse = generateFollowUpResponse(response, testCase.prompt, 'order-value');
    console.log(`   ✅ Detected REQUIRED follow-up: order-value input`);
    return result;
  }

  for (const { pattern, type } of requiredValuePatterns) {
    if (responseLower.includes(pattern)) {
      result.isFollowUp = true;
      result.questionType = 'value-input';
      result.suggestedResponse = generateFollowUpResponse(response, testCase.prompt, type);
      console.log(`   ✅ Detected REQUIRED follow-up: ${type} input`);
      return result;
    }
  }

  // Option selection patterns - when AI asks to choose from numbered options
  const optionSelectionPatterns = [
    'which option would you prefer',
    'which option do you prefer',
    'please select',
    'please choose',
    'select an option',
    'choose an option'
  ];

  // Check if response has numbered options (1. 2. 3. pattern)
  const hasNumberedOptions =
    /\b1\..*\b2\./s.test(responseLower) || responseLower.includes('option 1');
  const asksForOption = optionSelectionPatterns.some((p) => responseLower.includes(p));

  if (
    hasNumberedOptions &&
    (asksForOption ||
      responseLower.includes('would you like') ||
      responseLower.includes('please confirm'))
  ) {
    result.isFollowUp = true;
    result.questionType = 'confirmation';
    result.suggestedResponse = '1';
    console.log(`   ✅ Detected REQUIRED follow-up: option selection (responding with "1")`);
    return result;
  }

  // Confirmation patterns
  const confirmationPatterns = [
    'should i proceed',
    'shall i proceed',
    'want me to proceed',
    'do you confirm',
    'please confirm',
    'should i go ahead',
    'just to confirm',
    ', correct?',
    'is this correct',
    'should i create',
    'shall i create',
    'want me to create',
    'should i add',
    'shall i add',
    'should i set',
    'shall i set',
    'ready to proceed',
    'want me to go ahead',
    'would you like me to proceed',
    'would you like me to create',
    'would you like me to add',
    'would you like me to set',
    'can i proceed',
    'may i proceed',
    'want me to set this up',
    'should i set this up',
    'shall i set this up',
    'do you want me to',
    'would you like to proceed',
    'would you like me to:',
    'please confirm if you',
    'once you confirm',
    "confirm and i'll",
    "confirm, i'll",
    'proceed with this',
    'make any other changes'
  ];

  for (const pattern of confirmationPatterns) {
    if (responseLower.includes(pattern)) {
      result.isFollowUp = true;
      result.questionType = 'confirmation';
      result.suggestedResponse = generateFollowUpResponse(
        response,
        testCase.prompt,
        'confirmation'
      );
      console.log(`   ✅ Detected REQUIRED follow-up: confirmation question`);
      return result;
    }
  }

  console.log(`   ℹ️ No required follow-up detected in response`);
  return result;
}
