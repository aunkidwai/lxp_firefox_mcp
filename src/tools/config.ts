import { z } from 'zod';
import { requirePage } from '../browser.js';
import { waitForPageReady } from '../helpers/waiter.js';
import { saveErrorScreenshot } from '../helpers/storage.js';
import { loadSelectorOverrides, saveSelectorOverrides } from '../helpers/selectors.js';
import type { Page } from 'playwright';

export const discoverSelectorsSchema = z.object({
  page: z.enum(['login', 'dashboard', 'course', 'track', 'class_list', 'class_detail', 'current']).describe(
    'Which page to discover selectors on. Use "current" to analyze whatever page is currently loaded.'
  ),
});

/**
 * DOM inspection script that runs in the browser context.
 * Searches for elements matching common patterns and returns candidate selectors.
 */
function buildDiscoveryScript(pageType: string): string {
  return `
    (() => {
      const results = {};

      function describeEl(el) {
        const tag = el.tagName.toLowerCase();
        const id = el.id ? '#' + el.id : '';
        const classes = el.className && typeof el.className === 'string'
          ? '.' + el.className.trim().split(/\\s+/).join('.')
          : '';
        const type = el.getAttribute('type') ? '[type="' + el.getAttribute('type') + '"]' : '';
        const role = el.getAttribute('role') ? '[role="' + el.getAttribute('role') + '"]' : '';
        const dataTestId = el.getAttribute('data-testid') ? '[data-testid="' + el.getAttribute('data-testid') + '"]' : '';
        const name = el.getAttribute('name') ? '[name="' + el.getAttribute('name') + '"]' : '';
        const text = el.textContent?.trim().slice(0, 50) || '';
        return { tag, id, classes, type, role, dataTestId, name, text, selector: tag + id + classes + type + role + dataTestId + name };
      }

      function findCandidates(label, strategy) {
        try {
          const els = strategy();
          results[label] = els.slice(0, 5).map(describeEl);
        } catch(e) {
          results[label] = { error: e.message };
        }
      }

      const pageType = ${JSON.stringify(pageType)};

      if (pageType === 'login' || pageType === 'current') {
        findCandidates('LOGIN_EMAIL', () =>
          [...document.querySelectorAll('input[type="email"], input[name="email"], input[placeholder*="mail" i], input[autocomplete="email"]')]
        );
        findCandidates('LOGIN_PASSWORD', () =>
          [...document.querySelectorAll('input[type="password"], input[name="password"]')]
        );
        findCandidates('LOGIN_SUBMIT', () =>
          [...document.querySelectorAll('button[type="submit"], form button, .login-btn, button')]
            .filter(el => {
              const t = el.textContent?.toLowerCase() || '';
              return t.includes('log in') || t.includes('login') || t.includes('sign in') || t.includes('submit') || el.getAttribute('type') === 'submit';
            })
        );
        findCandidates('LOGIN_ERROR', () =>
          [...document.querySelectorAll('.error, .error-message, .alert-danger, .alert-error, [role="alert"]')]
        );
      }

      if (pageType === 'dashboard' || pageType === 'current') {
        findCandidates('LOGGED_IN_INDICATOR', () =>
          [...document.querySelectorAll('img[alt*="avatar" i], img[alt*="profile" i], .avatar, .user-avatar, .user-profile, .profile-pic, [data-testid*="user"], [data-testid*="avatar"], [data-testid*="profile"]')]
        );
        findCandidates('DASHBOARD_CONTENT', () =>
          [...document.querySelectorAll('.dashboard, .home, .my-courses, [data-testid*="dashboard"], [class*="dashboard"], [class*="program"], main')]
        );
        findCandidates('COURSE_CARD', () => {
          // Look for repeating card-like structures
          const candidates = [...document.querySelectorAll('[class*="course"], [class*="program"], [class*="card"], [data-testid*="course"], [data-testid*="program"]')];
          // Filter to only elements that look like list items (have siblings with same class)
          return candidates.filter(el => {
            if (!el.className || typeof el.className !== 'string') return false;
            const mainClass = el.className.split(' ')[0];
            return mainClass && document.querySelectorAll('.' + mainClass).length > 1;
          });
        });
        findCandidates('COURSE_NAME', () =>
          [...document.querySelectorAll('[class*="course"] h1, [class*="course"] h2, [class*="course"] h3, [class*="course"] h4, [class*="program"] h3, [class*="program"] h4, [class*="card"] h3, [class*="card-title"], [class*="course-name"], [class*="course-title"], [class*="program-name"], [class*="program-title"]')]
        );
      }

      if (pageType === 'course' || pageType === 'current') {
        findCandidates('TRACK_ITEM', () => {
          const candidates = [...document.querySelectorAll('[class*="track"], [class*="module"], [class*="section"], [class*="unit"], [data-testid*="track"], [data-testid*="module"]')];
          return candidates.filter(el => {
            if (!el.className || typeof el.className !== 'string') return false;
            const mainClass = el.className.split(' ')[0];
            return mainClass && document.querySelectorAll('.' + mainClass).length > 1;
          });
        });
        findCandidates('TRACK_NAME', () =>
          [...document.querySelectorAll('[class*="track"] h3, [class*="track"] h4, [class*="module"] h3, [class*="module"] h4, [class*="track-name"], [class*="track-title"], [class*="module-name"], [class*="module-title"]')]
        );
      }

      if (pageType === 'track' || pageType === 'class_list' || pageType === 'current') {
        findCandidates('TAB_PAST_CLASSES', () =>
          [...document.querySelectorAll('[role="tab"], button, a, [class*="tab"]')]
            .filter(el => {
              const t = el.textContent?.toLowerCase() || '';
              return t.includes('past') && (t.includes('class') || t.includes('session') || t.length < 30);
            })
        );
        findCandidates('CLASS_ITEM', () => {
          const candidates = [...document.querySelectorAll('[class*="class"], [class*="session"], [class*="lecture"], [data-testid*="class"], [data-testid*="session"]')];
          return candidates.filter(el => {
            if (!el.className || typeof el.className !== 'string') return false;
            const mainClass = el.className.split(' ')[0];
            return mainClass && document.querySelectorAll('.' + mainClass).length > 1;
          });
        });
        findCandidates('CLASS_NAME', () =>
          [...document.querySelectorAll('[class*="class"] h3, [class*="class"] h4, [class*="session"] h3, [class*="session"] h4, [class*="class-name"], [class*="class-title"], [class*="session-name"], [class*="session-title"]')]
        );
        findCandidates('CLASS_DATE', () =>
          [...document.querySelectorAll('[class*="class"] time, [class*="session"] time, [class*="date"], [class*="class-date"], [class*="session-date"]')]
        );
        findCandidates('VIEW_DETAILS_BTN', () =>
          [...document.querySelectorAll('button, a')]
            .filter(el => {
              const t = el.textContent?.toLowerCase() || '';
              return t.includes('view detail') || t.includes('details') || t.includes('view class');
            })
        );
      }

      if (pageType === 'class_detail' || pageType === 'current') {
        findCandidates('TAB_TRANSCRIPT', () =>
          [...document.querySelectorAll('[role="tab"], button, a, [class*="tab"]')]
            .filter(el => (el.textContent?.toLowerCase() || '').includes('transcript'))
        );
        findCandidates('TAB_RESOURCES', () =>
          [...document.querySelectorAll('[role="tab"], button, a, [class*="tab"]')]
            .filter(el => (el.textContent?.toLowerCase() || '').includes('resource'))
        );
        findCandidates('TRANSCRIPT_CONTENT', () =>
          [...document.querySelectorAll('[class*="transcript"], [data-testid*="transcript"], .transcript-content, .transcript-body, .transcript-text, pre, [class*="caption"]')]
        );
        findCandidates('RESOURCE_ITEM', () => {
          const candidates = [...document.querySelectorAll('[class*="resource"], [class*="attachment"], [class*="download"], [data-testid*="resource"]')];
          return candidates.filter(el => {
            if (!el.className || typeof el.className !== 'string') return false;
            const mainClass = el.className.split(' ')[0];
            return mainClass && document.querySelectorAll('.' + mainClass).length > 1;
          });
        });
        findCandidates('RESOURCE_LINK', () =>
          [...document.querySelectorAll('[class*="resource"] a, [class*="attachment"] a, a[download], a[href*="download"], a[href*=".pdf"], a[href*=".ppt"]')]
        );
      }

      // Always capture page metadata
      results._meta = {
        url: location.href,
        title: document.title,
        bodyClasses: document.body.className,
        totalElements: document.querySelectorAll('*').length,
      };

      return results;
    })()
  `;
}

export async function discoverSelectors(args: z.infer<typeof discoverSelectorsSchema>) {
  const page = requirePage();

  try {
    await waitForPageReady(page);

    // Run the discovery script
    const discovered = await page.evaluate(buildDiscoveryScript(args.page));

    // Build selector recommendations from the discovered elements
    const recommendations: Record<string, string> = {};
    const report: Record<string, any> = {};

    for (const [key, candidates] of Object.entries(discovered as Record<string, any>)) {
      if (key === '_meta') {
        report._meta = candidates;
        continue;
      }
      if (candidates?.error) {
        report[key] = { status: 'error', error: candidates.error };
        continue;
      }
      if (!Array.isArray(candidates) || candidates.length === 0) {
        report[key] = { status: 'not_found', candidates: [] };
        continue;
      }

      // Pick the best selector: prefer data-testid > id > specific class > tag+class
      const best = candidates[0];
      let selector = '';
      if (best.dataTestId) {
        selector = best.tag + best.dataTestId;
      } else if (best.id) {
        selector = best.tag + best.id;
      } else if (best.classes && best.classes.split('.').filter(Boolean).length <= 3) {
        selector = best.tag + best.classes;
      } else {
        selector = best.selector;
      }

      recommendations[key] = selector;
      report[key] = {
        status: 'found',
        recommended: selector,
        candidates: candidates.map((c: any) => ({
          selector: c.selector,
          text: c.text,
        })),
      };
    }

    return {
      content: [{ type: 'text' as const, text: JSON.stringify({ recommendations, report }, null, 2) }],
    };
  } catch (error: any) {
    try { await saveErrorScreenshot(await page.screenshot()); } catch {}
    return {
      content: [{ type: 'text' as const, text: JSON.stringify({ error: error.message, currentUrl: page.url() }) }],
    };
  }
}

// --- apply_selectors ---

export const applySelectorsSchema = z.object({
  selectors: z.record(z.string()).describe(
    'Map of selector keys (e.g. LOGIN_EMAIL, COURSE_CARD) to CSS selector strings to override the defaults'
  ),
});

export async function applySelectors(args: z.infer<typeof applySelectorsSchema>) {
  try {
    // Load existing overrides, merge with new ones
    const existing = await loadSelectorOverrides();
    const merged = { ...existing, ...args.selectors };
    await saveSelectorOverrides(merged);

    return {
      content: [{ type: 'text' as const, text: JSON.stringify({
        success: true,
        message: `Applied ${Object.keys(args.selectors).length} selector overrides (${Object.keys(merged).length} total)`,
        overrides: merged,
      }) }],
    };
  } catch (error: any) {
    return {
      content: [{ type: 'text' as const, text: JSON.stringify({ success: false, error: error.message }) }],
    };
  }
}

// --- get_selectors ---

export const getSelectorsSchema = z.object({});

export async function getSelectors() {
  try {
    const { getActiveSelectors } = await import('../helpers/selectors.js');
    const active = getActiveSelectors();
    const overrides = await loadSelectorOverrides();

    return {
      content: [{ type: 'text' as const, text: JSON.stringify({
        active,
        overrides,
        hasOverrides: Object.keys(overrides).length > 0,
      }, null, 2) }],
    };
  } catch (error: any) {
    return {
      content: [{ type: 'text' as const, text: JSON.stringify({ error: error.message }) }],
    };
  }
}
