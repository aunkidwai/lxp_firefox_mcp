import { z } from 'zod';
import { requirePage } from '../browser.js';
import { SELECTORS } from '../helpers/selectors.js';
import { waitForPageReady, waitForAnySelector, politeDelay } from '../helpers/waiter.js';
import { saveErrorScreenshot, saveTranscript, saveResource, saveManifest } from '../helpers/storage.js';

export const scrapeAllPastClassesSchema = z.object({
  outputDir: z.string().optional().describe('Output directory (uses default if not specified)'),
  includeResources: z.boolean().optional().default(true).describe('Whether to download resources too'),
});

export async function scrapeAllPastClasses(args: z.infer<typeof scrapeAllPastClassesSchema>) {
  const page = requirePage();
  const results: {
    classesScraped: number;
    transcriptsSaved: number;
    resourcesDownloaded: number;
    errors: string[];
    classes: Array<{ name: string; transcriptFile?: string; resources?: Array<{ name: string; file?: string }> }>;
  } = {
    classesScraped: 0,
    transcriptsSaved: 0,
    resourcesDownloaded: 0,
    errors: [],
    classes: [],
  };

  try {
    // Click Past Classes tab
    const tabSelector = await waitForAnySelector(page, SELECTORS.TAB_PAST_CLASSES, { timeout: 10000 });
    if (tabSelector) {
      await page.click(tabSelector);
      await waitForPageReady(page);
    }

    // Get all class items
    const classSelector = await waitForAnySelector(page, SELECTORS.CLASS_ITEM, { timeout: 15000 });
    if (!classSelector) {
      return {
        content: [{ type: 'text' as const, text: JSON.stringify({ ...results, message: 'No past classes found.' }) }],
      };
    }

    const classCount = await page.$$eval(classSelector, items => items.length);
    const listPageUrl = page.url();

    for (let i = 0; i < classCount; i++) {
      try {
        // Re-navigate to list page if needed
        if (page.url() !== listPageUrl) {
          await page.goto(listPageUrl, { waitUntil: 'domcontentloaded' });
          await waitForPageReady(page);

          // Re-click past classes tab
          const tab = await waitForAnySelector(page, SELECTORS.TAB_PAST_CLASSES, { timeout: 10000 });
          if (tab) {
            await page.click(tab);
            await waitForPageReady(page);
          }
        }

        // Re-query class items (DOM may have changed)
        const currentClassSelector = await waitForAnySelector(page, SELECTORS.CLASS_ITEM, { timeout: 10000 });
        if (!currentClassSelector) break;

        const items = await page.$$(currentClassSelector);
        if (i >= items.length) break;

        const classItem = items[i];

        // Get class name
        const className = await classItem.evaluate((el, nameSelectors) => {
          const nameEl = nameSelectors.split(',').reduce<Element | null>((found, sel) => {
            return found || el.querySelector(sel.trim());
          }, null);
          return nameEl?.textContent?.trim() || el.textContent?.trim()?.slice(0, 80) || `Class ${i + 1}`;
        }, SELECTORS.CLASS_NAME) || `Class ${i + 1}`;

        const classResult: { name: string; transcriptFile?: string; resources?: Array<{ name: string; file?: string }> } = { name: className };

        // Click View Details
        let clicked = false;
        for (const sel of SELECTORS.VIEW_DETAILS_BTN.split(',')) {
          const btn = await classItem.$(sel.trim());
          if (btn) {
            await btn.click();
            clicked = true;
            break;
          }
        }
        if (!clicked) {
          const link = await classItem.$('a');
          if (link) await link.click();
          else await classItem.click();
        }

        await waitForPageReady(page, 15000);
        await politeDelay();

        // Extract transcript
        try {
          const transcriptTab = await waitForAnySelector(page, SELECTORS.TAB_TRANSCRIPT, { timeout: 5000 });
          if (transcriptTab) {
            await page.click(transcriptTab);
            await waitForPageReady(page);

            const contentSel = await waitForAnySelector(page, SELECTORS.TRANSCRIPT_CONTENT, { timeout: 10000 });
            if (contentSel) {
              const transcript = await page.$eval(contentSel, el => el.textContent?.trim() || '');
              if (transcript) {
                const filePath = await saveTranscript(transcript, className);
                classResult.transcriptFile = filePath;
                results.transcriptsSaved++;
              }
            }
          }
        } catch (err: any) {
          results.errors.push(`Transcript error for "${className}": ${err.message}`);
        }

        // Extract and download resources
        if (args.includeResources) {
          try {
            const resourcesTab = await waitForAnySelector(page, SELECTORS.TAB_RESOURCES, { timeout: 5000 });
            if (resourcesTab) {
              await page.click(resourcesTab);
              await waitForPageReady(page);

              const resourceSel = await waitForAnySelector(page, SELECTORS.RESOURCE_ITEM, { timeout: 5000 });
              if (resourceSel) {
                const resourceLinks = await page.$$eval(resourceSel, (items, linkSel) => {
                  return items.map((item) => {
                    const linkEl = linkSel.split(',').reduce<HTMLAnchorElement | null>((found, sel) => {
                      return found || item.querySelector(sel.trim()) as HTMLAnchorElement | null;
                    }, null);
                    return {
                      name: item.textContent?.trim()?.slice(0, 100) || 'resource',
                      url: linkEl?.href || '',
                    };
                  }).filter(r => r.url);
                }, SELECTORS.RESOURCE_LINK);

                classResult.resources = [];
                for (const resource of resourceLinks) {
                  try {
                    const response = await page.context().request.get(resource.url);
                    const buffer = Buffer.from(await response.body());
                    const filename = resource.url.split('/').pop()?.split('?')[0] || `resource-${Date.now()}`;
                    const filePath = await saveResource(buffer, filename, className);
                    classResult.resources.push({ name: resource.name, file: filePath });
                    results.resourcesDownloaded++;
                  } catch (err: any) {
                    classResult.resources.push({ name: resource.name });
                    results.errors.push(`Resource download error for "${resource.name}": ${err.message}`);
                  }
                  await politeDelay(500);
                }
              }
            }
          } catch (err: any) {
            results.errors.push(`Resources error for "${className}": ${err.message}`);
          }
        }

        results.classes.push(classResult);
        results.classesScraped++;

        // Navigate back
        await page.goBack();
        await waitForPageReady(page);
        await politeDelay();

      } catch (err: any) {
        results.errors.push(`Error processing class ${i}: ${err.message}`);
        try { await saveErrorScreenshot(await page.screenshot()); } catch {}
        // Try to recover by going back to list
        try {
          await page.goto(listPageUrl, { waitUntil: 'domcontentloaded' });
          await waitForPageReady(page);
        } catch {}
      }
    }

    // Save manifest
    await saveManifest({
      scrapedAt: new Date().toISOString(),
      ...results,
    });

    return {
      content: [{ type: 'text' as const, text: JSON.stringify({
        classesScraped: results.classesScraped,
        transcriptsSaved: results.transcriptsSaved,
        resourcesDownloaded: results.resourcesDownloaded,
        errors: results.errors.length > 0 ? results.errors : undefined,
      }) }],
    };
  } catch (error: any) {
    try { await saveErrorScreenshot(await page.screenshot()); } catch {}
    return {
      content: [{ type: 'text' as const, text: JSON.stringify({ ...results, error: error.message }) }],
    };
  }
}
