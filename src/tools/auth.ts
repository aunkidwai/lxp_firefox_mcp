import { z } from 'zod';
import { requirePage, saveAuthState } from '../browser.js';
import { SELECTORS } from '../helpers/selectors.js';
import { waitForPageReady, waitForAnySelector } from '../helpers/waiter.js';
import { saveErrorScreenshot } from '../helpers/storage.js';

export const loginSchema = z.object({
  email: z.string().describe('UpGrad account email address'),
  password: z.string().describe('UpGrad account password'),
});

export async function login(args: z.infer<typeof loginSchema>) {
  const page = requirePage();

  try {
    await page.goto('https://lxp.upgrad.com/', { waitUntil: 'domcontentloaded' });
    await waitForPageReady(page);

    // Wait for login form
    const emailSelector = await waitForAnySelector(page, SELECTORS.LOGIN_EMAIL, { timeout: 15000 });
    if (!emailSelector) {
      // Maybe already logged in
      const loggedIn = await waitForAnySelector(page, SELECTORS.LOGGED_IN_INDICATOR, { timeout: 5000 });
      if (loggedIn) {
        return {
          content: [{ type: 'text' as const, text: JSON.stringify({ success: true, message: 'Already logged in', currentUrl: page.url() }) }],
        };
      }
      throw new Error('Could not find login form or logged-in indicator');
    }

    // Fill in credentials
    await page.fill(emailSelector, args.email);

    const passwordSelector = await waitForAnySelector(page, SELECTORS.LOGIN_PASSWORD);
    if (!passwordSelector) throw new Error('Could not find password field');
    await page.fill(passwordSelector, args.password);

    // Submit
    const submitSelector = await waitForAnySelector(page, SELECTORS.LOGIN_SUBMIT);
    if (!submitSelector) throw new Error('Could not find submit button');
    await page.click(submitSelector);

    // Wait for navigation after login
    await waitForPageReady(page, 20000);

    // Check for error messages
    const errorSelector = await waitForAnySelector(page, SELECTORS.LOGIN_ERROR, { timeout: 3000 });
    if (errorSelector) {
      const errorText = await page.textContent(errorSelector);
      return {
        content: [{ type: 'text' as const, text: JSON.stringify({ success: false, message: `Login failed: ${errorText}`, currentUrl: page.url() }) }],
      };
    }

    // Save session state for future use
    await saveAuthState();

    return {
      content: [{ type: 'text' as const, text: JSON.stringify({ success: true, message: 'Login successful', currentUrl: page.url() }) }],
    };
  } catch (error: any) {
    try { await saveErrorScreenshot(await page.screenshot()); } catch {}
    return {
      content: [{ type: 'text' as const, text: JSON.stringify({ success: false, error: error.message, currentUrl: page.url() }) }],
    };
  }
}

export const checkLoginStatusSchema = z.object({});

export async function checkLoginStatus() {
  const page = requirePage();

  try {
    const loggedInSelector = await waitForAnySelector(page, SELECTORS.LOGGED_IN_INDICATOR, { timeout: 5000 });
    const dashboardSelector = await waitForAnySelector(page, SELECTORS.DASHBOARD_CONTENT, { timeout: 3000 });

    const loggedIn = !!(loggedInSelector || dashboardSelector);

    return {
      content: [{ type: 'text' as const, text: JSON.stringify({ loggedIn, currentUrl: page.url() }) }],
    };
  } catch (error: any) {
    return {
      content: [{ type: 'text' as const, text: JSON.stringify({ loggedIn: false, currentUrl: page.url(), error: error.message }) }],
    };
  }
}
