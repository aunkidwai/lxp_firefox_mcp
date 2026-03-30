import type { Page } from 'playwright';

/**
 * Wait for the page to be in a stable state after navigation or interaction.
 */
export async function waitForPageReady(page: Page, timeout = 15000): Promise<void> {
  await page.waitForLoadState('domcontentloaded', { timeout });
  // networkidle can hang on SPAs with persistent connections; use a shorter timeout
  try {
    await page.waitForLoadState('networkidle', { timeout: 5000 });
  } catch {
    // Acceptable — SPA may have ongoing WebSocket or polling connections
  }
}

/**
 * Try multiple selectors and return the first one that matches.
 */
export async function waitForAnySelector(
  page: Page,
  selectorString: string,
  options: { state?: 'visible' | 'attached'; timeout?: number } = {}
): Promise<string | null> {
  const { state = 'visible', timeout = 10000 } = options;
  const selectors = selectorString.split(',').map(s => s.trim());

  const promises = selectors.map(async (sel) => {
    try {
      await page.waitForSelector(sel, { state, timeout });
      return sel;
    } catch {
      return null;
    }
  });

  const results = await Promise.all(promises);
  return results.find(r => r !== null) ?? null;
}

/**
 * Scroll to the bottom of the page to trigger lazy-loaded content.
 */
export async function scrollToBottom(page: Page, delay = 500): Promise<void> {
  await page.evaluate(async (scrollDelay) => {
    await new Promise<void>((resolve) => {
      let totalHeight = 0;
      const distance = 300;
      const timer = setInterval(() => {
        window.scrollBy(0, distance);
        totalHeight += distance;
        if (totalHeight >= document.body.scrollHeight) {
          clearInterval(timer);
          resolve();
        }
      }, scrollDelay);
    });
  }, delay);
}

/**
 * Wait with a polite delay (for rate limiting).
 */
export async function politeDelay(ms = 1500): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, ms));
}
