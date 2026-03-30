import { z } from 'zod';
import { requirePage, launchBrowser as launchBrowserFn, closeBrowser as closeBrowserFn, getPage } from '../browser.js';
import { waitForPageReady } from '../helpers/waiter.js';
import { saveScreenshot as saveScreenshotFile, saveErrorScreenshot } from '../helpers/storage.js';

// --- launch_browser ---

export const launchBrowserSchema = z.object({
  headless: z.boolean().optional().default(false).describe('Run browser in headless mode (default: false)'),
});

export async function launchBrowser(args: z.infer<typeof launchBrowserSchema>) {
  try {
    const headless = process.env.HEADLESS === 'true' || args.headless;
    await launchBrowserFn(headless);
    return {
      content: [{ type: 'text' as const, text: JSON.stringify({ success: true, message: 'Browser launched', headless }) }],
    };
  } catch (error: any) {
    return {
      content: [{ type: 'text' as const, text: JSON.stringify({ success: false, error: error.message }) }],
    };
  }
}

// --- close_browser ---

export const closeBrowserSchema = z.object({});

export async function closeBrowser() {
  try {
    await closeBrowserFn();
    return {
      content: [{ type: 'text' as const, text: JSON.stringify({ success: true, message: 'Browser closed' }) }],
    };
  } catch (error: any) {
    return {
      content: [{ type: 'text' as const, text: JSON.stringify({ success: false, error: error.message }) }],
    };
  }
}

// --- screenshot ---

export const screenshotSchema = z.object({
  filename: z.string().optional().describe('Filename for the screenshot'),
  fullPage: z.boolean().optional().default(false).describe('Capture the full page'),
});

export async function screenshot(args: z.infer<typeof screenshotSchema>) {
  const page = requirePage();

  try {
    const buffer = await page.screenshot({ fullPage: args.fullPage });
    const filePath = await saveScreenshotFile(Buffer.from(buffer), args.filename);
    return {
      content: [{ type: 'text' as const, text: JSON.stringify({ success: true, filePath }) }],
    };
  } catch (error: any) {
    return {
      content: [{ type: 'text' as const, text: JSON.stringify({ success: false, error: error.message }) }],
    };
  }
}

// --- get_page_content ---

export const getPageContentSchema = z.object({
  selector: z.string().optional().describe('CSS selector to get content from (defaults to full page)'),
});

export async function getPageContent(args: z.infer<typeof getPageContentSchema>) {
  const page = requirePage();

  try {
    let content: string;
    if (args.selector) {
      await page.waitForSelector(args.selector, { state: 'visible', timeout: 10000 });
      content = await page.$eval(args.selector, el => el.textContent?.trim() || '');
    } else {
      content = await page.evaluate(() => document.body.innerText);
    }

    return {
      content: [{ type: 'text' as const, text: JSON.stringify({ content, url: page.url() }) }],
    };
  } catch (error: any) {
    try { await saveErrorScreenshot(await page.screenshot()); } catch {}
    return {
      content: [{ type: 'text' as const, text: JSON.stringify({ content: '', error: error.message, url: page.url() }) }],
    };
  }
}

// --- navigate ---

export const navigateSchema = z.object({
  url: z.string().describe('URL to navigate to'),
});

export async function navigate(args: z.infer<typeof navigateSchema>) {
  const page = requirePage();

  try {
    await page.goto(args.url, { waitUntil: 'domcontentloaded' });
    await waitForPageReady(page);

    const title = await page.title();
    return {
      content: [{ type: 'text' as const, text: JSON.stringify({ success: true, url: page.url(), title }) }],
    };
  } catch (error: any) {
    try { await saveErrorScreenshot(await page.screenshot()); } catch {}
    return {
      content: [{ type: 'text' as const, text: JSON.stringify({ success: false, error: error.message, url: page.url() }) }],
    };
  }
}

// --- click ---

export const clickSchema = z.object({
  selector: z.string().describe('CSS selector or Playwright text selector of the element to click'),
});

export async function click(args: z.infer<typeof clickSchema>) {
  const page = requirePage();

  try {
    await page.waitForSelector(args.selector, { state: 'visible', timeout: 10000 });
    await page.click(args.selector);
    await waitForPageReady(page);

    return {
      content: [{ type: 'text' as const, text: JSON.stringify({ success: true, url: page.url() }) }],
    };
  } catch (error: any) {
    try { await saveErrorScreenshot(await page.screenshot()); } catch {}
    return {
      content: [{ type: 'text' as const, text: JSON.stringify({ success: false, error: error.message, url: page.url() }) }],
    };
  }
}
