import { z } from 'zod';
import { requirePage } from '../browser.js';
import { SELECTORS } from '../helpers/selectors.js';
import { waitForPageReady, waitForAnySelector } from '../helpers/waiter.js';
import { saveErrorScreenshot } from '../helpers/storage.js';

// --- list_courses ---

export const listCoursesSchema = z.object({});

export async function listCourses() {
  const page = requirePage();

  try {
    await waitForPageReady(page);
    const cardSelector = await waitForAnySelector(page, SELECTORS.COURSE_CARD, { timeout: 15000 });
    if (!cardSelector) {
      return { content: [{ type: 'text' as const, text: JSON.stringify({ courses: [], message: 'No course cards found. You may need to navigate to the dashboard first.' }) }] };
    }

    const courses = await page.$$eval(cardSelector, (cards, nameSelectors) => {
      return cards.map((card, index) => {
        const nameEl = nameSelectors.split(',').reduce<Element | null>((found, sel) => {
          return found || card.querySelector(sel.trim());
        }, null);
        const linkEl = card.querySelector('a');
        return {
          name: nameEl?.textContent?.trim() || card.textContent?.trim()?.slice(0, 100) || `Course ${index + 1}`,
          url: linkEl?.getAttribute('href') || undefined,
          index,
        };
      });
    }, SELECTORS.COURSE_NAME);

    return { content: [{ type: 'text' as const, text: JSON.stringify({ courses }) }] };
  } catch (error: any) {
    try { await saveErrorScreenshot(await page.screenshot()); } catch {}
    return { content: [{ type: 'text' as const, text: JSON.stringify({ courses: [], error: error.message, currentUrl: page.url() }) }] };
  }
}

// --- select_course ---

export const selectCourseSchema = z.object({
  courseNameOrId: z.string().describe('Course name (partial match) or index number'),
});

export async function selectCourse(args: z.infer<typeof selectCourseSchema>) {
  const page = requirePage();

  try {
    const cardSelector = await waitForAnySelector(page, SELECTORS.COURSE_CARD, { timeout: 10000 });
    if (!cardSelector) throw new Error('No course cards found on the page');

    const cards = await page.$$(cardSelector);
    let targetCard = null;

    // Try matching by index
    const index = parseInt(args.courseNameOrId, 10);
    if (!isNaN(index) && index >= 0 && index < cards.length) {
      targetCard = cards[index];
    }

    // Try matching by name
    if (!targetCard) {
      const searchTerm = args.courseNameOrId.toLowerCase();
      for (const card of cards) {
        const text = await card.textContent();
        if (text && text.toLowerCase().includes(searchTerm)) {
          targetCard = card;
          break;
        }
      }
    }

    if (!targetCard) {
      return { content: [{ type: 'text' as const, text: JSON.stringify({ success: false, message: `Course "${args.courseNameOrId}" not found` }) }] };
    }

    // Try clicking a link inside the card, or the card itself
    const link = await targetCard.$('a');
    if (link) {
      await link.click();
    } else {
      await targetCard.click();
    }

    await waitForPageReady(page, 15000);

    return {
      content: [{ type: 'text' as const, text: JSON.stringify({ success: true, courseName: args.courseNameOrId, currentUrl: page.url() }) }],
    };
  } catch (error: any) {
    try { await saveErrorScreenshot(await page.screenshot()); } catch {}
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: false, error: error.message, currentUrl: page.url() }) }] };
  }
}

// --- list_tracks ---

export const listTracksSchema = z.object({});

export async function listTracks() {
  const page = requirePage();

  try {
    await waitForPageReady(page);
    const trackSelector = await waitForAnySelector(page, SELECTORS.TRACK_ITEM, { timeout: 15000 });
    if (!trackSelector) {
      return { content: [{ type: 'text' as const, text: JSON.stringify({ tracks: [], message: 'No tracks found. Make sure you are on a course page.' }) }] };
    }

    const tracks = await page.$$eval(trackSelector, (items, nameSelectors) => {
      return items.map((item, index) => {
        const nameEl = nameSelectors.split(',').reduce<Element | null>((found, sel) => {
          return found || item.querySelector(sel.trim());
        }, null);
        const linkEl = item.querySelector('a');
        return {
          name: nameEl?.textContent?.trim() || item.textContent?.trim()?.slice(0, 100) || `Track ${index + 1}`,
          url: linkEl?.getAttribute('href') || undefined,
          index,
        };
      });
    }, SELECTORS.TRACK_NAME);

    return { content: [{ type: 'text' as const, text: JSON.stringify({ tracks }) }] };
  } catch (error: any) {
    try { await saveErrorScreenshot(await page.screenshot()); } catch {}
    return { content: [{ type: 'text' as const, text: JSON.stringify({ tracks: [], error: error.message, currentUrl: page.url() }) }] };
  }
}

// --- select_track ---

export const selectTrackSchema = z.object({
  trackNameOrId: z.string().describe('Track/module name (partial match) or index number'),
});

export async function selectTrack(args: z.infer<typeof selectTrackSchema>) {
  const page = requirePage();

  try {
    const trackSelector = await waitForAnySelector(page, SELECTORS.TRACK_ITEM, { timeout: 10000 });
    if (!trackSelector) throw new Error('No tracks found on the page');

    const items = await page.$$(trackSelector);
    let target = null;

    const index = parseInt(args.trackNameOrId, 10);
    if (!isNaN(index) && index >= 0 && index < items.length) {
      target = items[index];
    }

    if (!target) {
      const searchTerm = args.trackNameOrId.toLowerCase();
      for (const item of items) {
        const text = await item.textContent();
        if (text && text.toLowerCase().includes(searchTerm)) {
          target = item;
          break;
        }
      }
    }

    if (!target) {
      return { content: [{ type: 'text' as const, text: JSON.stringify({ success: false, message: `Track "${args.trackNameOrId}" not found` }) }] };
    }

    const link = await target.$('a');
    if (link) {
      await link.click();
    } else {
      await target.click();
    }

    await waitForPageReady(page, 15000);

    return {
      content: [{ type: 'text' as const, text: JSON.stringify({ success: true, trackName: args.trackNameOrId, currentUrl: page.url() }) }],
    };
  } catch (error: any) {
    try { await saveErrorScreenshot(await page.screenshot()); } catch {}
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: false, error: error.message, currentUrl: page.url() }) }] };
  }
}

// --- list_past_classes ---

export const listPastClassesSchema = z.object({});

export async function listPastClasses() {
  const page = requirePage();

  try {
    await waitForPageReady(page);

    // Click the "Past Classes" tab
    const tabSelector = await waitForAnySelector(page, SELECTORS.TAB_PAST_CLASSES, { timeout: 10000 });
    if (tabSelector) {
      await page.click(tabSelector);
      await waitForPageReady(page);
    }

    const classSelector = await waitForAnySelector(page, SELECTORS.CLASS_ITEM, { timeout: 15000 });
    if (!classSelector) {
      return { content: [{ type: 'text' as const, text: JSON.stringify({ classes: [], message: 'No past classes found.' }) }] };
    }

    const selectors = { name: SELECTORS.CLASS_NAME, date: SELECTORS.CLASS_DATE };
    const classes = await page.$$eval(classSelector, (items, sels: { name: string; date: string }) => {
      return items.map((item, index) => {
        const nameEl = sels.name.split(',').reduce<Element | null>((found, sel) => {
          return found || item.querySelector(sel.trim());
        }, null);
        const dateEl = sels.date.split(',').reduce<Element | null>((found, sel) => {
          return found || item.querySelector(sel.trim());
        }, null);
        return {
          name: nameEl?.textContent?.trim() || item.textContent?.trim()?.slice(0, 100) || `Class ${index + 1}`,
          date: dateEl?.textContent?.trim() || undefined,
          index,
        };
      });
    }, selectors);

    return { content: [{ type: 'text' as const, text: JSON.stringify({ classes }) }] };
  } catch (error: any) {
    try { await saveErrorScreenshot(await page.screenshot()); } catch {}
    return { content: [{ type: 'text' as const, text: JSON.stringify({ classes: [], error: error.message, currentUrl: page.url() }) }] };
  }
}

// --- view_class_details ---

export const viewClassDetailsSchema = z.object({
  classNameOrId: z.string().describe('Class name (partial match) or index number'),
});

export async function viewClassDetails(args: z.infer<typeof viewClassDetailsSchema>) {
  const page = requirePage();

  try {
    const classSelector = await waitForAnySelector(page, SELECTORS.CLASS_ITEM, { timeout: 10000 });
    if (!classSelector) throw new Error('No class items found on the page');

    const items = await page.$$(classSelector);
    let target = null;

    const index = parseInt(args.classNameOrId, 10);
    if (!isNaN(index) && index >= 0 && index < items.length) {
      target = items[index];
    }

    if (!target) {
      const searchTerm = args.classNameOrId.toLowerCase();
      for (const item of items) {
        const text = await item.textContent();
        if (text && text.toLowerCase().includes(searchTerm)) {
          target = item;
          break;
        }
      }
    }

    if (!target) {
      return { content: [{ type: 'text' as const, text: JSON.stringify({ success: false, message: `Class "${args.classNameOrId}" not found` }) }] };
    }

    // Click "View Details" button within the class item, or the item itself
    const detailsBtn = await target.$(SELECTORS.VIEW_DETAILS_BTN.split(',')[0]);
    if (detailsBtn) {
      await detailsBtn.click();
    } else {
      // Try other selectors
      for (const sel of SELECTORS.VIEW_DETAILS_BTN.split(',')) {
        const btn = await target.$(sel.trim());
        if (btn) {
          await btn.click();
          break;
        }
      }
    }

    await waitForPageReady(page, 15000);

    // Detect available tabs
    const availableTabs: string[] = [];
    for (const tabName of ['Transcript', 'Resources', 'Recording', 'Notes']) {
      const found = await page.$(`[role="tab"]:has-text("${tabName}"), button:has-text("${tabName}"), a:has-text("${tabName}")`);
      if (found) availableTabs.push(tabName);
    }

    return {
      content: [{ type: 'text' as const, text: JSON.stringify({ success: true, className: args.classNameOrId, currentUrl: page.url(), availableTabs }) }],
    };
  } catch (error: any) {
    try { await saveErrorScreenshot(await page.screenshot()); } catch {}
    return { content: [{ type: 'text' as const, text: JSON.stringify({ success: false, error: error.message, currentUrl: page.url() }) }] };
  }
}
