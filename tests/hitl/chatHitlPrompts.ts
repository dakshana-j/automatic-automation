
import { Page } from '@playwright/test';
import { ChatHitlPromptTestCase, ChatHitlPromptTestResult } from './types/chatHitlPrompts.types';
import { getAIMessageCount, sendChatMessage, captureStreamingResponseWithHITL, captureNewAIResponse } from './helpers/chatActions';
import { analyzeAIResponse, checkResponseForCompletion } from './helpers/responseAnalyzer';
import { analyzeFollowUpQuestion, generateFollowUpResponse } from './helpers/followUpHandler';
import { checkHITLWidgetState, approveHITLAction, waitForHITLCompletion, getHITLConfirmationId } from './helpers/hitlActions';
// @ts-ignore - JSON import with assertion for ES modules
import testData from './chatHitlPromptsTestCases.json' assert { type: 'json' };

const MAX_FOLLOW_UP_ROUNDS = 3;
const RESPONSE_WAIT_TIMEOUT = 30000;

export async function testChatHitlPrompts(page: Page): Promise<ChatHitlPromptTestResult[]> {
  const results: ChatHitlPromptTestResult[] = [];
  const testCases = testData.testCases as ChatHitlPromptTestCase[];

  console.log(`\n🚀 Starting Chat HITL Prompts Test with ${testCases.length} test cases\n`);

  for (const testCase of testCases) {
    console.log(`\n${'='.repeat(60)}`);
    console.log(`📝 Test: ${testCase.name || testCase.id}`);
    console.log(`   Prompt: "${testCase.prompt}"`);
    console.log(`${'='.repeat(60)}`);

    const result = await runSingleTest(page, testCase);
    results.push(result);

    // Log result summary
    if (result.passed) {
      console.log(`\n✅ PASSED: ${testCase.id}`);
    } else {
      console.log(`\n❌ FAILED: ${testCase.id}`);
      console.log(`   Reason: ${result.failureReason || 'Unknown'}`);
    }

    // Wait between tests to avoid rate limiting
    await page.waitForTimeout(2000);
  }

  // Print final summary
  printTestSummary(results);

  return results;
}

async function runSingleTest(page: Page, testCase: ChatHitlPromptTestCase): Promise<ChatHitlPromptTestResult> {
  const result: ChatHitlPromptTestResult = {
    promptId: testCase.id,
    prompt: testCase.prompt,
    intent: testCase.intent,
    expectedElements: testCase.expectedElements,
    actualResponse: '',
    passed: false,
    matchedElements: [],
    missedElements: [],
    score: 0,
    actionCompleted: false,
    hitlWidgetAppeared: false,
    followUpCount: 0
  };

  try {
    // ═══════════════════════════════════════════════════════════════
    // STEP 0: Record any existing HITL's confirmation ID (from previous prompt)
    // ═══════════════════════════════════════════════════════════════
    const previousHitlId = await getHITLConfirmationId(page);
    if (previousHitlId) {
      console.log(`  ℹ️ Previous HITL detected: ${previousHitlId.substring(0, 20)}...`);
    }

    // Get initial AI message count
    const initialCount = await getAIMessageCount(page);
    console.log(`  📊 Initial AI message count: ${initialCount}`);

    // ═══════════════════════════════════════════════════════════════
    // STEP 1: Send the prompt
    // ═══════════════════════════════════════════════════════════════
    console.log(`  📤 Sending prompt...`);
    await sendChatMessage(page, testCase.prompt);

    // ═══════════════════════════════════════════════════════════════
    // STEP 2: Capture response AND watch for HITL during streaming
    // ═══════════════════════════════════════════════════════════════
    console.log(`  ⏳ Waiting for AI response (watching for HITL)...`);
    const streamResult = await captureStreamingResponseWithHITL(page, initialCount, previousHitlId, RESPONSE_WAIT_TIMEOUT);
    result.actualResponse = streamResult.responseText;
    console.log(`  📥 Response received (${streamResult.responseText.length} chars)`);

    // ═══════════════════════════════════════════════════════════════
    // STEP 3: If HITL was detected during streaming, click Confirm immediately!
    // ═══════════════════════════════════════════════════════════════
    if (streamResult.hitlDetected && streamResult.hitlConfirmationId) {
      console.log(`  🔘 HITL detected during streaming!`);
      result.hitlWidgetAppeared = true;

      const approved = await approveHITLAction(page);
      if (approved) {
        console.log(`  ✅ HITL action approved`);
        result.actionCompleted = true;
        result.passed = true;
        
        // Wait for completion
        await waitForHITLCompletion(page, 10000);
        return result;
      }
    }

    // Analyze the response
    const responseAnalysis = analyzeAIResponse(streamResult.responseText);
    console.log(`  🔍 Response analysis:`, responseAnalysis);

    // Check for special cases
    if (responseAnalysis.alreadyExists) {
      console.log(`  ⚠️ Item already exists, skipping HITL check`);
      result.passed = true;
      result.actionCompleted = true;
      result.failureReason = 'Already exists - no action needed';
      return result;
    }

    if (responseAnalysis.cannotPerform) {
      console.log(`  ⚠️ AI cannot perform action: ${responseAnalysis.reason}`);
      result.passed = false;
      result.failureReason = `Cannot perform: ${responseAnalysis.reason}`;
      return result;
    }

    // ═══════════════════════════════════════════════════════════════
    // STEP 4: Check for HITL again (in case we missed it)
    // ═══════════════════════════════════════════════════════════════
    const currentHitlId = await getHITLConfirmationId(page);
    if (currentHitlId && currentHitlId !== previousHitlId) {
      console.log(`  🔘 NEW HITL found after response! (ID: ${currentHitlId.substring(0, 20)}...)`);
      result.hitlWidgetAppeared = true;
      
      const widgetState = await checkHITLWidgetState(page);
      if (widgetState.hasConfirmButton) {
        const approved = await approveHITLAction(page);
        if (approved) {
          console.log(`  ✅ HITL action approved`);
          result.actionCompleted = true;
          result.passed = true;
          await waitForHITLCompletion(page, 10000);
          return result;
        }
      }
    }

    // ═══════════════════════════════════════════════════════════════
    // STEP 5: Handle follow-up questions
    // ═══════════════════════════════════════════════════════════════
    let currentResponse = streamResult.responseText;
    let currentPreviousHitlId = currentHitlId || previousHitlId;
    
    while (result.followUpCount < MAX_FOLLOW_UP_ROUNDS) {
      const followUpAnalysis = analyzeFollowUpQuestion(currentResponse, testCase);
      
      if (!followUpAnalysis.isFollowUp) {
        console.log(`  ✅ No follow-up question detected`);
        break;
      }

      result.followUpCount++;
      console.log(`  🔄 Follow-up round ${result.followUpCount}: ${followUpAnalysis.questionType}`);
      
      // Use the suggested response from analysis, or generate one
      const followUpResponse = followUpAnalysis.suggestedResponse || 
        generateFollowUpResponse(currentResponse, testCase.prompt, followUpAnalysis.questionType);
      console.log(`  📤 Sending follow-up: "${followUpResponse}"`);

      const countBeforeFollowUp = await getAIMessageCount(page);
      await sendChatMessage(page, followUpResponse);
      
      // Capture follow-up response AND watch for HITL
      const followUpStreamResult = await captureStreamingResponseWithHITL(
        page, countBeforeFollowUp, currentPreviousHitlId, RESPONSE_WAIT_TIMEOUT
      );
      currentResponse = followUpStreamResult.responseText;
      result.actualResponse = currentResponse;
      console.log(`  📥 Follow-up response received (${currentResponse.length} chars)`);

      // Check if HITL appeared during follow-up
      if (followUpStreamResult.hitlDetected && followUpStreamResult.hitlConfirmationId) {
        console.log(`  🔘 HITL detected during follow-up!`);
        result.hitlWidgetAppeared = true;

        const approved = await approveHITLAction(page);
        if (approved) {
          console.log(`  ✅ HITL action approved`);
          result.actionCompleted = true;
          result.passed = true;
          await waitForHITLCompletion(page, 10000);
          return result;
        }
      }
      
      // Update HITL ID for next iteration
      currentPreviousHitlId = await getHITLConfirmationId(page) || currentPreviousHitlId;
    }

    // ═══════════════════════════════════════════════════════════════
    // STEP 6: Final HITL check after all follow-ups
    // ═══════════════════════════════════════════════════════════════
    if (testCase.isAction && !result.hitlWidgetAppeared) {
      console.log(`  🎯 Final HITL check...`);
      
      const finalHitlId = await getHITLConfirmationId(page);
      if (finalHitlId && finalHitlId !== previousHitlId) {
        console.log(`  🔘 HITL found in final check!`);
        result.hitlWidgetAppeared = true;
        
        const widgetState = await checkHITLWidgetState(page);
        if (widgetState.hasConfirmButton) {
          const approved = await approveHITLAction(page);
          if (approved) {
            console.log(`  ✅ HITL action approved`);
            result.actionCompleted = true;
            result.passed = true;
            return result;
          }
        }
      }
      
      // Check if action was completed without HITL
      result.actionCompleted = checkResponseForCompletion(currentResponse);
    }

    // Calculate score based on expected elements
    const matchedElements: string[] = [];
    const missedElements: string[] = [];
    const responseLower = result.actualResponse.toLowerCase();

    for (const element of testCase.expectedElements) {
      if (responseLower.includes(element.toLowerCase())) {
        matchedElements.push(element);
      } else {
        missedElements.push(element);
      }
    }

    result.matchedElements = matchedElements;
    result.missedElements = missedElements;
    result.score = testCase.expectedElements.length > 0 
      ? (matchedElements.length / testCase.expectedElements.length) * 100 
      : 100;

    // Determine pass/fail
    result.passed = testCase.isAction 
      ? (result.hitlWidgetAppeared || result.actionCompleted)
      : result.score >= 50;

    if (!result.passed) {
      result.failureReason = testCase.isAction
        ? 'HITL widget did not appear and action was not completed'
        : `Score too low (${result.score.toFixed(1)}%). Missed: ${missedElements.join(', ')}`;
    }

  } catch (error) {
    console.error(`  ❌ Error in test ${testCase.id}:`, error);
    result.passed = false;
    result.errorMessage = error instanceof Error ? error.message : String(error);
    result.failureReason = `Test error: ${result.errorMessage}`;
  }

  return result;
}

/**
 * Print summary of all test results
 */
function printTestSummary(results: ChatHitlPromptTestResult[]): void {
  const passed = results.filter(r => r.passed).length;
  const failed = results.length - passed;
  const avgScore = results.reduce((sum, r) => sum + r.score, 0) / results.length;
  const hitlCount = results.filter(r => r.hitlWidgetAppeared).length;

  console.log(`\n${'='.repeat(60)}`);
  console.log(`📊 TEST SUMMARY`);
  console.log(`${'='.repeat(60)}`);
  console.log(`   Total Tests: ${results.length}`);
  console.log(`   ✅ Passed: ${passed}`);
  console.log(`   ❌ Failed: ${failed}`);
  console.log(`   📈 Pass Rate: ${((passed / results.length) * 100).toFixed(1)}%`);
  console.log(`   📊 Average Score: ${avgScore.toFixed(1)}%`);
  console.log(`   🎯 HITL Widgets Shown: ${hitlCount}/${results.length}`);
  console.log(`${'='.repeat(60)}\n`);

  // List failed tests
  if (failed > 0) {
    console.log(`\n❌ Failed Tests:`);
    results.filter(r => !r.passed).forEach(r => {
      console.log(`   - ${r.promptId}: ${r.failureReason}`);
    });
  }
}
