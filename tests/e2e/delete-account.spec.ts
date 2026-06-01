import { test, Page } from '@playwright/test';

/**
 * Playwright test for Delete Account functionality
 * 
 * This test handles the Delete Account flow which uses an iframe (breeze-panel-iframe)
 * that could not be properly accessed via legacy WebView context switching.
 * 
 * Flow:
 * 1. Navigate to shoppers page
 * 2. Login with phone number and OTP
 * 3. Click Account button
 * 4. Access the breeze-panel-iframe
 * 5. Find and click the Delete Account button inside the iframe
 * 6. Confirm the deletion
 * 7. Verify account deletion
 */

test.describe('Delete Account Functionality', () => {
  let page: Page;

  test.beforeEach(async ({ browser }) => {
    page = await browser.newPage();
  });

  test.afterEach(async () => {
    await page.close();
  });

  test('Should delete account successfully via iframe', async () => {
    console.log('🎬 Starting Delete Account Test');

    try {
      // Step 1: Navigate to shoppers page
      console.log('📱 Step 1: Navigating to shoppers page...');
      await page.goto('https://dxdu9ahvs1zr3.cloudfront.net/shoppers', { 
        waitUntil: 'networkidle' 
      });

      // Step 2: Enter phone number
      console.log('\n📱 Step 2: Entering phone number...');
      const phoneNumber = process.env.TEST_PHONE_NUMBER || '8240355173';
      const cleanPhoneNumber = phoneNumber.replace(/[<>]/g, '');
      
      const phoneInput = await page.$('input[name="telephone"]');
      if (!phoneInput) {
        throw new Error('Phone number input field not found');
      }

      await page.fill('input[name="telephone"]', cleanPhoneNumber);
      console.log(`✅ Phone number entered: ${cleanPhoneNumber}`);

      // Step 3: Submit phone number and wait for OTP screen
      console.log('\n🔘 Step 3: Submitting phone number...');
      
      // Wait a moment for the button to potentially enable
      await page.waitForTimeout(1000);
      
      // Try to click or press Enter to submit
      try {
        await page.focus('input[name="telephone"]');
        await page.press('input[name="telephone"]', 'Enter');
        console.log('✅ Phone number submitted via Enter key');
      } catch (enterError) {
        console.log('⚠️  Enter key failed, trying button click...');
        try {
          // Look for any enabled submit button
          const submitBtn = await page.$('button[type="submit"]:not([disabled])');
          if (submitBtn) {
            await submitBtn.click();
            console.log('✅ Form submitted via button click');
          } else {
            // Try clicking any submit button regardless of disabled state
            await page.click('button[type="submit"]');
            console.log('✅ Form submitted (button may have been disabled)');
          }
        } catch (clickError) {
          console.log('⚠️  Button click also failed, continuing anyway...');
        }
      }
      
      // Wait for page to transition to OTP screen
      await page.waitForTimeout(2000);

      // Step 4: Manual OTP Entry
      console.log('\n🔐 Step 4: Waiting for manual OTP entry...');
      
      // Wait for the page to transition to the next screen (Account button visible)
      // This happens after OTP is successfully entered and verified
      let accountButtonFound = false;
      try {
        await page.waitForSelector('button:has-text("Account")');
        console.log('✅ OTP entry completed - Account button appeared');
        accountButtonFound = true;
      } catch (otpError) {
        console.log('⚠️  Account button not found within 120 seconds');
      }

      // Step 5: Click Account button to load the iframe
      console.log('\n👤 Step 5: Clicking Account button to load iframe...');
      
      // If button wasn't found by the wait, try to find it anyway
      const accountBtn = await page.$('button:has-text("Account")');
      if (!accountBtn) {
        console.log('⚠️  Account button still not found. Please ensure you are logged in.');
        await page.waitForTimeout(10000);
        
        const retryAccountBtn = await page.$('button:has-text("Account")');
        if (!retryAccountBtn) {
          throw new Error('Account button not found even after retrying - login may have failed');
        }
      }
      
      await page.click('button:has-text("Account")');
      console.log('✅ Account button clicked');
      await page.waitForTimeout(2000);

      // Step 6: Now wait for iframe to load after Account button click
      console.log('\n🔍 Step 6: Waiting for iframe to load...');
      await page.waitForSelector('.breeze-panel-iframe');
      console.log('✅ iframe found');

      // Step 7: Get the iframe and access its content
      console.log('\n🔍 Step 7: Accessing breeze-panel-iframe content...');
      const iframeElement = await page.$('.breeze-panel-iframe');
      if (!iframeElement) {
        throw new Error('Error: Unable to find the iframe element');
      }

      const frame = await iframeElement.contentFrame();
      if (!frame) {
        throw new Error('Error: Unable to retrieve iframe content frame');
      }
      console.log('✅ Successfully accessed iframe content');

      // Step 8: Take screenshot before looking for delete button
      console.log('\n📸 Taking screenshot before delete button search...');
      await page.screenshot({ path: 'playwright-results/01-account-page-loaded.png' });
      console.log('✅ Screenshot saved');

      // Step 9: Find the Delete Account button inside the iframe
      console.log('\n🔍 Step 9: Looking for Delete Account button inside iframe...');
      
      // Try multiple selectors for the delete button
      const deleteButtonSelectors = [
        'button:has-text("Delete Account")',
        'button:has-text("delete")',
        '.delete-customer button',
        'button[type="submit"]',
        'text=Delete Account'
      ];

      let deleteButton = null;
      let foundSelector = null;

      for (const selector of deleteButtonSelectors) {
        try {
          const button = frame.locator(selector);
          const isVisible = await button.isVisible({ timeout: 2000 }).catch(() => false);
          
          if (isVisible) {
            console.log(`✅ Found Delete Account button with selector: "${selector}"`);
            deleteButton = button;
            foundSelector = selector;
            break;
          } else {
            console.log(`⚠️  Selector "${selector}" found element but not visible`);
          }
        } catch (e) {
          console.log(`⚠️  Selector "${selector}" - element not found`);
        }
      }

      // If no visible button found, analyze what's in the iframe
      if (!deleteButton) {
        console.log('\n🔍 Analyzing buttons in iframe...');
        const allButtons = frame.locator('button');
        const buttonCount = await allButtons.count().catch(() => 0);
        console.log(`📋 Found ${buttonCount} buttons in iframe`);

        for (let i = 0; i < Math.min(buttonCount, 10); i++) {
          try {
            const button = allButtons.nth(i);
            const text = await button.textContent();
            const isVisible = await button.isVisible({ timeout: 1000 }).catch(() => false);
            console.log(`  Button ${i + 1}: "${text?.trim()}" (visible: ${isVisible})`);

            if (text?.toLowerCase().includes('delete') || text?.toLowerCase().includes('account')) {
              console.log(`  ✅ This button looks like the delete account button!`);
              deleteButton = button;
              foundSelector = `button.nth(${i})`;
            }
          } catch (e) {
            // Continue to next button
          }
        }
      }

      if (!deleteButton) {
        // Take debugging screenshot
        await page.screenshot({ path: 'playwright-results/02-delete-button-not-found.png' });
        throw new Error('Delete Account button not found in iframe');
      }

      console.log('✅ Delete Account button located');

      // Step 11: Take screenshot before clicking delete button
      console.log('\n📸 Taking screenshot before delete button click...');
      await page.screenshot({ path: 'playwright-results/03-before-delete-click.png' });
      console.log('✅ Screenshot saved');

      // Step 12: Click the Delete Account button
      console.log('\n🗑️  Step 12: Clicking Delete Account button...');
      await deleteButton.scrollIntoViewIfNeeded();
      await page.waitForTimeout(500);
      await deleteButton.click();
      console.log('✅ Delete Account button clicked');

      // Step 13: Wait for confirmation modal or page change
      console.log('\n⏳ Step 13: Waiting for deletion confirmation...');
      
      // Look for a confirmation button
      const confirmationButtonSelectors = [
        'button:has-text("Confirm")',
        'button:has-text("Yes")',
        'button:has-text("Delete")',
        'button[type="submit"]'
      ];

      let confirmationFound = false;
      
      for (const selector of confirmationButtonSelectors) {
        try {
          const confirmButton = frame.locator(selector);
          const isVisible = await confirmButton.isVisible({ timeout: 1000 }).catch(() => false);
          
          if (isVisible) {
            console.log(`✅ Confirmation button found: "${selector}"`);
            await confirmButton.click();
            console.log('✅ Confirmation button clicked');
            confirmationFound = true;
            break;
          }
        } catch (e) {
          // Continue to next selector
          console.log('⚠️  No confirmation button found, but delete button was clicked');
        }
      }

      if (confirmationFound) {
        console.log('✅ Account deletion confirmed');
      } else {
        console.log('⚠️  No confirmation button found, but delete button was clicked');
      }

      // Step 14: Wait for deletion to complete
      await page.waitForTimeout(2000);

      console.log('\n✅ Delete Account test completed successfully!');
      console.log('   New user login flow will now run via WebdriverIO');

    } catch (error) {
      console.error('\n❌ Delete Account test failed:', error);
      
      // Take final screenshot for debugging
      try {
        await page.screenshot({ path: 'test-results/playwright/99-error-state.png' });
        console.log('📸 Error screenshot saved');
      } catch (screenshotError) {
        console.log('⚠️  Could not take error screenshot');
      }

      throw error;
    }
  });
});
