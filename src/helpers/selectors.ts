import { promises as fs } from 'fs';
import path from 'path';

const OVERRIDES_PATH = path.join(process.cwd(), 'selector-overrides.json');

/**
 * Default CSS/XPath selectors for UpGrad LXP.
 * These are educated guesses — use discover_selectors to auto-detect real ones.
 */
export const DEFAULT_SELECTORS = {
  // Login page
  LOGIN_EMAIL: 'input[type="email"], input[name="email"], #email',
  LOGIN_PASSWORD: 'input[type="password"], input[name="password"], #password',
  LOGIN_SUBMIT: 'button[type="submit"], .login-btn, button:has-text("Log In"), button:has-text("Sign In")',
  LOGIN_ERROR: '.error-message, .alert-danger, [role="alert"]',

  // Logged-in indicators
  LOGGED_IN_INDICATOR: '.user-avatar, .user-profile, .avatar, [data-testid="user-menu"], .navbar-user',
  DASHBOARD_CONTENT: '.dashboard, .home-content, .my-courses, [data-testid="dashboard"]',

  // Course listing
  COURSE_CARD: '.course-card, [data-testid="course-item"], .program-card, .course-item',
  COURSE_NAME: '.course-name, .course-title, .program-name, .program-title, h3, h4',
  COURSE_LINK: 'a',

  // Track / module listing
  TRACK_ITEM: '.track-item, .module-item, .track-card, .module-card, [data-testid="track-item"]',
  TRACK_NAME: '.track-name, .module-name, .track-title, .module-title, h3, h4',

  // Classes tabs
  TAB_PAST_CLASSES: '[data-tab="past"], .tab-past, button:has-text("Past Classes"), a:has-text("Past Classes"), [role="tab"]:has-text("Past")',
  TAB_UPCOMING_CLASSES: '[data-tab="upcoming"], button:has-text("Upcoming"), a:has-text("Upcoming")',

  // Class list
  CLASS_ITEM: '.class-item, .session-item, .class-card, .session-card, [data-testid="class-item"]',
  CLASS_NAME: '.class-name, .session-title, .class-title, h3, h4',
  CLASS_DATE: '.class-date, .session-date, time',
  VIEW_DETAILS_BTN: '.view-details, button:has-text("View Details"), a:has-text("View Details"), button:has-text("Details")',

  // Class detail tabs
  TAB_TRANSCRIPT: '[data-tab="transcript"], button:has-text("Transcript"), a:has-text("Transcript"), [role="tab"]:has-text("Transcript")',
  TAB_RESOURCES: '[data-tab="resources"], button:has-text("Resources"), a:has-text("Resources"), [role="tab"]:has-text("Resources")',

  // Transcript content
  TRANSCRIPT_CONTENT: '.transcript-content, .transcript-body, .transcript-text, [data-testid="transcript"]',
  TRANSCRIPT_LOAD_MORE: '.load-more, button:has-text("Load More"), button:has-text("Show More")',

  // Resources
  RESOURCE_ITEM: '.resource-item, .attachment-item, .resource-card, [data-testid="resource-item"]',
  RESOURCE_LINK: '.resource-item a, .attachment-link, a[download], a[href*="download"]',
  RESOURCE_NAME: '.resource-name, .attachment-name, .file-name',

  // Navigation / back
  BACK_BUTTON: 'button:has-text("Back"), a:has-text("Back"), .back-btn, [aria-label="Back"]',
  BREADCRUMB: '.breadcrumb, nav[aria-label="breadcrumb"]',
} as const;

export type SelectorKey = keyof typeof DEFAULT_SELECTORS;

/** In-memory cache of overrides, loaded once on first access. */
let overridesCache: Record<string, string> | null = null;

/**
 * Load selector overrides from the JSON config file.
 */
export async function loadSelectorOverrides(): Promise<Record<string, string>> {
  if (overridesCache !== null) return overridesCache;
  try {
    const data = await fs.readFile(OVERRIDES_PATH, 'utf-8');
    overridesCache = JSON.parse(data);
    return overridesCache!;
  } catch {
    overridesCache = {};
    return overridesCache;
  }
}

/**
 * Save selector overrides to disk and update the in-memory cache.
 */
export async function saveSelectorOverrides(overrides: Record<string, string>): Promise<void> {
  overridesCache = overrides;
  await fs.writeFile(OVERRIDES_PATH, JSON.stringify(overrides, null, 2));
}

/**
 * Get the active selectors (defaults merged with any overrides).
 * Call this after awaiting loadSelectorOverrides() at least once.
 */
export function getActiveSelectors(): Record<string, string> {
  const base: Record<string, string> = { ...DEFAULT_SELECTORS };
  if (overridesCache) {
    for (const [key, value] of Object.entries(overridesCache)) {
      base[key] = value;
    }
  }
  return base;
}

/**
 * Get a single selector value, with override taking priority over default.
 */
export function sel(key: SelectorKey): string {
  if (overridesCache && key in overridesCache) {
    return overridesCache[key]!;
  }
  return DEFAULT_SELECTORS[key];
}

// Keep backward compatibility: SELECTORS is a proxy that reads through sel()
export const SELECTORS: Record<SelectorKey, string> = new Proxy(
  {} as Record<SelectorKey, string>,
  {
    get(_target, prop: string) {
      if (prop in DEFAULT_SELECTORS) {
        return sel(prop as SelectorKey);
      }
      return undefined;
    },
  }
);
