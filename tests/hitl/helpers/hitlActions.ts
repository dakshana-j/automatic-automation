
import { expect, Page } from '@playwright/test';
import { HITLWidgetState } from '../types/chatHitlPrompts.types';

export async function getHITLConfirmationId(page: Page): Promise<string | null> {
  const hitlCards = page.locator('[data-pw="function-confirmation-card"]');
  const count = await hitlCards.count();
  if (count > 0) {
    return await hitlCards.last().getAttribute('data-confirmation-id');
  }
  return null;
}

export async function checkHITLWidgetState(page: Page): Promise<HITLWidgetState> {
 
  const hitlCards = page.locator('[data-pw="function-confirmation-card"], .function-confirmation-card');
  const count = await hitlCards.count();
  
  if (count === 0) {
    return {
      isVisible: false,
      hasConfirmButton: false,
      hasCancelButton: false,
      actionDescription: null
    };
  }
  
  // Get the last (most recent) HITL card
  const hitlCard = hitlCards.last();
  const confirmBtn = hitlCard.locator('[data-pw="confirm-btn"]');
  const cancelBtn = hitlCard.locator('[data-pw="edit-in-chat-btn"]');
  
  const hasConfirm = await confirmBtn.count() > 0;
  const hasCancel = await cancelBtn.count() > 0;
  
  let actionDescription: string | null = null;
  const descElement = hitlCard.locator('.action-description, .confirmation-text, p').first();
  if (await descElement.count() > 0) {
    actionDescription = await descElement.textContent();
  }
  
  return {
    isVisible: true,
    hasConfirmButton: hasConfirm,
    hasCancelButton: hasCancel,
    actionDescription
  };
}

/**
 * Dismiss any existing HITL widget by clicking cancel/edit
 */
export async function dismissExistingHITL(page: Page): Promise<boolean> {
  const hitlCards = page.locator('[data-pw="function-confirmation-card"]');
  const count = await hitlCards.count();
  if (count > 0) {
    const cancelBtn = hitlCards.last().locator('[data-pw="edit-in-chat-btn"]');
    if (await cancelBtn.count() > 0) {
      await cancelBtn.click();
      await page.waitForTimeout(1000);
      console.log('  🔄 Dismissed existing HITL widget');
      return true;
    }
  }
  return false;
}

/**
 * Approve the HITL action by clicking confirm
 */
export async function approveHITLAction(page: Page): Promise<boolean> {
  const hitlCards = page.locator('[data-pw="function-confirmation-card"]');
  const count = await hitlCards.count();
  if (count === 0) {
    throw new Error('No HITL card found to approve');
  }
  const confirmBtn = hitlCards.last().locator('[data-pw="confirm-btn"]');
  await expect(confirmBtn).toBeVisible();
  await confirmBtn.click();
  console.log('  ✅ Clicked HITL confirm button');
  await page.waitForTimeout(2000);
  return true;
}

/**
 * Cancel the HITL action
 */
export async function cancelHITLAction(page: Page): Promise<boolean> {
  const hitlCards = page.locator('[data-pw="function-confirmation-card"]');
  const count = await hitlCards.count();
  if (count === 0) {
    throw new Error('No HITL card found to cancel');
  }
  const cancelBtn = hitlCards.last().locator('[data-pw="edit-in-chat-btn"]');
  await expect(cancelBtn).toBeVisible();
  await cancelBtn.click();
  console.log('  ❌ Clicked HITL cancel button');
  await page.waitForTimeout(1000);
  return true;
}

/**
 * Wait for HITL widget to appear with timeout
 */
export async function waitForHITLWidget(page: Page, timeoutMs: number = 15000): Promise<boolean> {
  const startTime = Date.now();
  
  while (Date.now() - startTime < timeoutMs) {
    const state = await checkHITLWidgetState(page);
    if (state.isVisible && state.hasConfirmButton) {
      return true;
    }
    await page.waitForTimeout(1000);
  }
  
  return false;
}

/**
 * Wait for HITL widget to disappear after action
 */
export async function waitForHITLCompletion(page: Page, timeoutMs: number = 10000): Promise<boolean> {
  const startTime = Date.now();
  
  while (Date.now() - startTime < timeoutMs) {
    const state = await checkHITLWidgetState(page);
    if (!state.isVisible) {
      return true;
    }
    await page.waitForTimeout(500);
  }
  
  return false;
}
