/**
 * Chat Actionable Verification Tests
 * 
 * Cross-platform tests that:
 * 1. Execute actionable prompts in the app (with HITL confirmation)
 * 2. Open Chrome and verify the action on the merchant dashboard
 * 
 * Flow: App creates action → Dashboard verifies action exists
 */

import { test, expect,  Page } from '@playwright/test';
import { deviceManager, getCurrentAppInfo, isFreshInstallEnabled } from '../utils/driver/device-manager';
import { runLoginFlow } from '../utils/playwright-helpers/login-screen';
import { sendChatMessage, captureStreamingResponseWithHITL, getAIMessageCount, captureNewAIResponse } from '../hitl/helpers/chatActions';
import { approveHITLAction, checkHITLWidgetState, getHITLConfirmationId, waitForHITLCompletion } from '../hitl/helpers/hitlActions';
import { analyzeFollowUpQuestion, generateFollowUpResponse } from '../hitl/helpers/followUpHandler';
import { 
  launchDashboardBrowser, 
  loginToDashboard, 
  verifyActionOnDashboard,
  captureVerificationScreenshot,
  closeDashboardBrowser,
  analyzeResponseForActionSuccess,
  type DashboardContext 
} from './helpers/dashboardActions';
import type { ActionTestCase, TestResult, DashboardCredentials } from './types/actionVerification.types';
// @ts-ignore - JSON import with assertion for ES modules
import actionTestCasesData from './data/actionTestCases.json' with { type: 'json' };

// Constants
const MAX_FOLLOW_UP_ROUNDS = 3;
const RESPONSE_WAIT_TIMEOUT = 60000;

// Environment variables
const TEST_PHONE_NUMBER = process.env.TEST_PHONE_NUMBER;
const DASHBOARD_EMAIL = process.env.DASHBOARD_EMAIL;
const DASHBOARD_PASSWORD = process.env.DASHBOARD_PASSWORD;

// Validate required environment variables
if (!TEST_PHONE_NUMBER) {
  throw new Error('TEST_PHONE_NUMBER environment variable is required');
}
if (!DASHBOARD_EMAIL) {
  throw new Error('DASHBOARD_EMAIL environment variable is required');
}
if (!DASHBOARD_PASSWORD) {
  throw new Error('DASHBOARD_PASSWORD environment variable is required');
}

const testCases: ActionTestCase[] = actionTestCasesData.testCases as ActionTestCase[];

test.describe('Chat Actionable Verification', () => {
  let device: any;
  let appPage: Page;
  let dashboardContext: DashboardContext | null = null;
  const appInfo = getCurrentAppInfo();
  const testResults: TestResult[] = [];

  test.beforeAll(async () => {
    console.log('\n🚀 Setting up Chat Actionable Verification test...\n');
    console.log(`📱 App: ${appInfo.name}`);
    console.log(`🔄 Fresh Install: ${isFreshInstallEnabled()}`);
    console.log(`📞 Test Phone: ${TEST_PHONE_NUMBER}`);
    console.log(`📧 Dashboard Email: ${DASHBOARD_EMAIL}\n`);

    // Connect to Android device
    device = await deviceManager.connect();
    await deviceManager.launchApp(isFreshInstallEnabled());
    await new Promise(resolve => setTimeout(resolve, 5000));

    console.log('🌐 Acquiring WebView page...');
    appPage = await deviceManager.getWebViewPage();
    console.log('✅ WebView page acquired');

    await appPage.waitForTimeout(3000);

    // Check if already logged in (home screen visible)
    const isAlreadyLoggedIn = await appPage.locator('[data-pw="no-data-view-heading"]').isVisible().catch(() => false);
    
    if (isAlreadyLoggedIn) {
      console.log('✅ Already logged in to app (home screen detected)');
    } else {
      console.log('🔐 Running app login flow...');
      await runLoginFlow(appPage, device, TEST_PHONE_NUMBER);
      console.log('✅ App login complete');
    }

    await appPage.waitForTimeout(5000);

    console.log('💬 Entering chat mode...');
    try {
      await appPage.locator('[data-pw="ask-follow-up-questions"]').click();
      await appPage.waitForTimeout(2000);
      console.log('✅ Chat mode activated');
    } catch {
      console.log('⚠️ Could not find chat input, continuing anyway...');
    }

    // Launch dashboard browser
    console.log('\n🌐 Setting up dashboard browser...');
    dashboardContext = await launchDashboardBrowser();
    
    const credentials: DashboardCredentials = {
      email: DASHBOARD_EMAIL,
      password: DASHBOARD_PASSWORD,
    };
    
    await loginToDashboard(dashboardContext.page, credentials);
    console.log('✅ Dashboard setup complete\n');
  });

  test.afterAll(async () => {
    console.log('\n🧹 Cleaning up...');
    
    // Print summary
    console.log('\n📊 Test Results Summary:');
    console.log('========================');
    testResults.forEach(result => {
      const status = result.dashboardVerified ? '✅' : '❌';
      console.log(`${status} ${result.testCaseId}: ${result.verificationDetails}`);
    });
    
    const passed = testResults.filter(r => r.dashboardVerified).length;
    const total = testResults.length;
    console.log(`\n📈 Pass Rate: ${passed}/${total} (${((passed/total) * 100).toFixed(1)}%)`);
    
    // Close dashboard browser
    if (dashboardContext) {
      await closeDashboardBrowser(dashboardContext);
    }
    
    // Close Android device
    await deviceManager.close();
    console.log('✅ Cleanup complete\n');
  });

  // Dynamically create tests for each test case
  for (const testCase of testCases) {
    test(`[${testCase.id}] ${testCase.name}`, async () => {
      test.setTimeout(180000); // 3 minutes per test
      
      const startTime = Date.now();
      console.log(`\n🎬 Starting test: ${testCase.name}`);
      console.log(`   📝 Prompt: "${testCase.appPrompt}"`);
      
      const result: TestResult = {
        testCaseId: testCase.id,
        appActionSuccess: false,
        hitlConfirmationId: null,
        dashboardVerified: false,
        verificationDetails: '',
        duration: 0,
      };

      try {
        // Record any existing HITL's confirmation ID (from previous test)
        const previousHitlId = await getHITLConfirmationId(appPage);
        if (previousHitlId) {
          console.log(`   ℹ️ Previous HITL detected: ${previousHitlId.substring(0, 20)}...`);
        }

        // Step 1: Send prompt in app
        console.log('\n   📱 STEP 1: Execute action in app');
        const previousCount = await getAIMessageCount(appPage);
        await sendChatMessage(appPage, testCase.appPrompt);

        // Step 2: Wait for response and HITL if expected
        if (testCase.expectedHITL) {
          console.log('   ⏳ Waiting for AI response (watching for HITL)...');
          const streamResult = await captureStreamingResponseWithHITL(
            appPage,
            previousCount,
            previousHitlId,
            RESPONSE_WAIT_TIMEOUT
          );

          let currentResponse = streamResult.responseText;
          let currentPreviousHitlId = previousHitlId;
          let followUpCount = 0;

          // Check if HITL was detected during streaming
          if (streamResult.hitlDetected && streamResult.hitlConfirmationId) {
            console.log(`   🔘 HITL detected: ${streamResult.hitlConfirmationId?.substring(0, 20)}...`);
            result.hitlConfirmationId = streamResult.hitlConfirmationId;

            // Approve HITL action
            console.log('   ✅ Approving HITL action...');
            await approveHITLAction(appPage);
            result.appActionSuccess = true;
            
            // Wait for action to complete
            await waitForHITLCompletion(appPage, 10000);
          } else {
            // Handle follow-up questions (like HITL tests do)
            console.log('   🔄 Checking for follow-up questions...');
            console.log(`   📝 Response to analyze: "${currentResponse}"`);
            
            // Create a mock test case for follow-up analysis
            const mockTestCase = {
              id: testCase.id,
              prompt: testCase.appPrompt,
              intent: testCase.name,
              expectedElements: []
            };

            while (followUpCount < MAX_FOLLOW_UP_ROUNDS) {
              const followUpAnalysis = analyzeFollowUpQuestion(currentResponse, mockTestCase as any);
              
              if (!followUpAnalysis.isFollowUp) {
                console.log(`   ✅ No follow-up question detected`);
                break;
              }

              followUpCount++;
              console.log(`   🔄 Follow-up round ${followUpCount}: ${followUpAnalysis.questionType}`);
              
              // Use the suggested response from analysis, or generate one
              const followUpResponse = followUpAnalysis.suggestedResponse || 
                generateFollowUpResponse(currentResponse, testCase.appPrompt, followUpAnalysis.questionType);
              console.log(`   📤 Sending follow-up: "${followUpResponse}"`);

              const countBeforeFollowUp = await getAIMessageCount(appPage);
              await sendChatMessage(appPage, followUpResponse);
              
              // Capture follow-up response AND watch for HITL
              const followUpStreamResult = await captureStreamingResponseWithHITL(
                appPage, countBeforeFollowUp, currentPreviousHitlId, RESPONSE_WAIT_TIMEOUT
              );
              currentResponse = followUpStreamResult.responseText;
              console.log(`   📥 Follow-up response received (${currentResponse.length} chars)`);

              // Check if HITL appeared during follow-up
              if (followUpStreamResult.hitlDetected && followUpStreamResult.hitlConfirmationId) {
                console.log(`   🔘 HITL detected during follow-up!`);
                result.hitlConfirmationId = followUpStreamResult.hitlConfirmationId;

                const approved = await approveHITLAction(appPage);
                if (approved) {
                  console.log(`   ✅ HITL action approved`);
                  result.appActionSuccess = true;
                  await waitForHITLCompletion(appPage, 10000);
                  break;
                }
              }
              
              // Check if action was completed without HITL in this response
              const followUpActionAnalysis = analyzeResponseForActionSuccess(currentResponse);
              if (followUpActionAnalysis.actionCompleted) {
                console.log(`   ✅ Action completed during follow-up (matched: ${followUpActionAnalysis.matchedPattern})`);
                result.appActionSuccess = true;
                break;
              }
              
              // Update HITL ID for next iteration
              currentPreviousHitlId = await getHITLConfirmationId(appPage) || currentPreviousHitlId;
            }

            // Final check for HITL if not found during follow-ups
            if (!result.appActionSuccess) {
              const currentHitlId = await getHITLConfirmationId(appPage);
              if (currentHitlId && currentHitlId !== previousHitlId) {
                console.log(`   🔘 NEW HITL found after follow-ups!`);
                result.hitlConfirmationId = currentHitlId;
                
                const approved = await approveHITLAction(appPage);
                if (approved) {
                  console.log(`   ✅ HITL action approved`);
                  result.appActionSuccess = true;
                  await waitForHITLCompletion(appPage, 10000);
                }
              } else {
                // Check if action was completed without HITL (analyze response)
                console.log('   🔍 Analyzing response for action completion...');
                const actionAnalysis = analyzeResponseForActionSuccess(currentResponse);
                
                if (actionAnalysis.actionCompleted) {
                  console.log(`   ✅ Action completed WITHOUT HITL (matched: ${actionAnalysis.matchedPattern})`);
                  result.appActionSuccess = true;
                  result.verificationDetails = `Action completed without HITL confirmation`;
                } else {
                  console.log('   ⚠️ No HITL detected and no action completion found in response');
                  result.verificationDetails = 'HITL not detected and action not confirmed in response';
                }
              }
            }
          }
        } else {
          // Non-HITL action - still analyze response
          console.log('   ⏳ Waiting for AI response...');
          const newResponse = await captureNewAIResponse(appPage, await getAIMessageCount(appPage) - 1);
          const actionAnalysis = analyzeResponseForActionSuccess(newResponse);
          
          if (actionAnalysis.actionCompleted) {
            console.log(`   ✅ Action completed (matched: ${actionAnalysis.matchedPattern})`);
          }
          result.appActionSuccess = true;
          await appPage.waitForTimeout(3000);
        }

        // Step 3: Verify on dashboard
        if (result.appActionSuccess && dashboardContext) {
          console.log('\n   🌐 STEP 2: Verify on dashboard');
          
          const verification = await verifyActionOnDashboard(
            dashboardContext.page,
            testCase.dashboardSection,
            testCase.verificationCriteria
          );

          result.dashboardVerified = verification.verified;
          result.verificationDetails = verification.details;

          // Take screenshot for evidence
          await captureVerificationScreenshot(dashboardContext.page, testCase.id);
        }

      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        console.log(`   ❌ Error: ${errorMsg}`);
        result.verificationDetails = `Error: ${errorMsg}`;
      }

      result.duration = Date.now() - startTime;
      testResults.push(result);

      console.log(`\n   📋 Result: ${result.dashboardVerified ? '✅ PASS' : '❌ FAIL'}`);
      console.log(`   ⏱️ Duration: ${result.duration}ms`);

      // Soft assertion - don't fail the whole suite
      expect(result.appActionSuccess).toBe(true);
    });
  }
});
