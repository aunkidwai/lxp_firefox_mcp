import { z } from 'zod';
import { requirePage } from '../browser.js';
import { SELECTORS } from '../helpers/selectors.js';
import { waitForPageReady, waitForAnySelector, scrollToBottom } from '../helpers/waiter.js';
import { saveErrorScreenshot, saveTranscript as saveTranscriptFile, saveResource as saveResourceFile } from '../helpers/storage.js';

// --- extract_transcript ---

export const extractTranscriptSchema = z.object({
  classNameOrId: z.string().optional().describe('Optional class name for labeling the output'),
});

export async function extractTranscript(args: z.infer<typeof extractTranscriptSchema>) {
  const page = requirePage();

  try {
    // Click the Transcript tab
    const tabSelector = await waitForAnySelector(page, SELECTORS.TAB_TRANSCRIPT, { timeout: 10000 });
    if (tabSelector) {
      await page.click(tabSelector);
      await waitForPageReady(page);
    }

    // Wait for transcript content
    const contentSelector = await waitForAnySelector(page, SELECTORS.TRANSCRIPT_CONTENT, { timeout: 15000 });
    if (!contentSelector) {
      return {
        content: [{ type: 'text' as const, text: JSON.stringify({ transcript: '', className: args.classNameOrId, wordCount: 0, message: 'No transcript content found. The selector may need updating.' }) }],
      };
    }

    // Try to load all content (click "Load More" buttons)
    let loadMoreAttempts = 0;
    while (loadMoreAttempts < 20) {
      const loadMoreSelector = await waitForAnySelector(page, SELECTORS.TRANSCRIPT_LOAD_MORE, { timeout: 2000 });
      if (!loadMoreSelector) break;
      try {
        await page.click(loadMoreSelector);
        await waitForPageReady(page, 5000);
        loadMoreAttempts++;
      } catch {
        break;
      }
    }

    // Scroll to bottom to trigger any lazy loading
    await scrollToBottom(page);
    await new Promise(r => setTimeout(r, 1000));

    // Extract text
    const transcript = await page.$eval(contentSelector, (el) => el.textContent?.trim() || '');
    const wordCount = transcript.split(/\s+/).filter(Boolean).length;

    return {
      content: [{ type: 'text' as const, text: JSON.stringify({ transcript, className: args.classNameOrId, wordCount }) }],
    };
  } catch (error: any) {
    try { await saveErrorScreenshot(await page.screenshot()); } catch {}
    return {
      content: [{ type: 'text' as const, text: JSON.stringify({ transcript: '', error: error.message, currentUrl: page.url() }) }],
    };
  }
}

// --- extract_resources ---

export const extractResourcesSchema = z.object({
  classNameOrId: z.string().optional().describe('Optional class name for labeling'),
});

export async function extractResources(args: z.infer<typeof extractResourcesSchema>) {
  const page = requirePage();

  try {
    // Click the Resources tab
    const tabSelector = await waitForAnySelector(page, SELECTORS.TAB_RESOURCES, { timeout: 10000 });
    if (tabSelector) {
      await page.click(tabSelector);
      await waitForPageReady(page);
    }

    const resourceSelector = await waitForAnySelector(page, SELECTORS.RESOURCE_ITEM, { timeout: 10000 });
    if (!resourceSelector) {
      return {
        content: [{ type: 'text' as const, text: JSON.stringify({ resources: [], message: 'No resources found.' }) }],
      };
    }

    const sels = { link: SELECTORS.RESOURCE_LINK, name: SELECTORS.RESOURCE_NAME };
    const resources = await page.$$eval(resourceSelector, (items, s: { link: string; name: string }) => {
      return items.map((item, index) => {
        const linkEl = s.link.split(',').reduce<HTMLAnchorElement | null>((found, sel) => {
          return found || item.querySelector(sel.trim()) as HTMLAnchorElement | null;
        }, null);
        const nameEl = s.name.split(',').reduce<Element | null>((found, sel) => {
          return found || item.querySelector(sel.trim());
        }, null);

        const url = linkEl?.href || '';
        const name = nameEl?.textContent?.trim() || linkEl?.textContent?.trim() || `Resource ${index + 1}`;
        const ext = url.split('.').pop()?.split('?')[0] || '';

        return { name, url, type: ext, index };
      });
    }, sels);

    return {
      content: [{ type: 'text' as const, text: JSON.stringify({ resources, className: args.classNameOrId }) }],
    };
  } catch (error: any) {
    try { await saveErrorScreenshot(await page.screenshot()); } catch {}
    return {
      content: [{ type: 'text' as const, text: JSON.stringify({ resources: [], error: error.message, currentUrl: page.url() }) }],
    };
  }
}

// --- download_resource ---

export const downloadResourceSchema = z.object({
  url: z.string().describe('URL of the resource to download'),
  filename: z.string().optional().describe('Filename to save as'),
  className: z.string().optional().describe('Class name for organizing in subdirectory'),
});

export async function downloadResource(args: z.infer<typeof downloadResourceSchema>) {
  const page = requirePage();

  try {
    // Use the browser context to fetch with cookies
    const response = await page.context().request.get(args.url);
    const buffer = Buffer.from(await response.body());
    const filename = args.filename || args.url.split('/').pop()?.split('?')[0] || `resource-${Date.now()}`;

    const filePath = await saveResourceFile(buffer, filename, args.className);

    return {
      content: [{ type: 'text' as const, text: JSON.stringify({ success: true, filePath, size: buffer.length }) }],
    };
  } catch (error: any) {
    return {
      content: [{ type: 'text' as const, text: JSON.stringify({ success: false, error: error.message, url: args.url }) }],
    };
  }
}

// --- save_transcript ---

export const saveTranscriptSchema = z.object({
  content: z.string().describe('Transcript text content'),
  filename: z.string().describe('Filename (without extension)'),
  format: z.enum(['md', 'txt', 'json']).optional().default('md').describe('Output format'),
});

export async function saveTranscript(args: z.infer<typeof saveTranscriptSchema>) {
  try {
    const filePath = await saveTranscriptFile(args.content, args.filename, args.format);

    return {
      content: [{ type: 'text' as const, text: JSON.stringify({ success: true, filePath }) }],
    };
  } catch (error: any) {
    return {
      content: [{ type: 'text' as const, text: JSON.stringify({ success: false, error: error.message }) }],
    };
  }
}
