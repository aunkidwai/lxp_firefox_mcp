import { firefox, type Browser, type BrowserContext, type Page } from 'playwright';
import path from 'path';

let browser: Browser | null = null;
let context: BrowserContext | null = null;
let page: Page | null = null;

const AUTH_STATE_PATH = path.join(process.cwd(), 'auth-state.json');
const USER_DATA_DIR = path.join(process.cwd(), '.browser-data');

export function getBrowser(): Browser | null {
  return browser;
}

export function getContext(): BrowserContext | null {
  return context;
}

export function getPage(): Page | null {
  return page;
}

export function requirePage(): Page {
  if (!page) {
    throw new Error('Browser not launched. Call launch_browser first.');
  }
  return page;
}

export async function launchBrowser(headless = false): Promise<void> {
  if (browser) {
    throw new Error('Browser is already launched. Call close_browser first to restart.');
  }

  browser = await firefox.launch({
    headless,
  });

  // Try to restore previous session state
  let storageState: string | undefined;
  try {
    const fs = await import('fs/promises');
    await fs.access(AUTH_STATE_PATH);
    storageState = AUTH_STATE_PATH;
  } catch {
    // No saved state, start fresh
  }

  context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    ...(storageState ? { storageState } : {}),
  });

  page = await context.newPage();
}

export async function saveAuthState(): Promise<void> {
  if (!context) return;
  await context.storageState({ path: AUTH_STATE_PATH });
}

export async function closeBrowser(): Promise<void> {
  if (context) {
    try {
      await saveAuthState();
    } catch {
      // Best effort
    }
    await context.close();
    context = null;
  }
  if (browser) {
    await browser.close();
    browser = null;
  }
  page = null;
}
