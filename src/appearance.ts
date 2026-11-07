/**
 * Turns display preferences into the page's appearance: `data-theme`, `data-motion` and
 * `data-text-size` on <html> (which index.css keys its dark colours, reduced motion and larger
 * root font size on) and the browser's theme colour.
 *
 * The inline script in index.html applies the same rules before the first paint, so a saved
 * theme never flashes the wrong colours. It has to stay tiny and dependency-free to run before
 * the app loads; src/test/appearance.test.ts runs it against this module to keep the two in step.
 */
import { settingsStore, type MotionPreference, type Settings, type ThemePreference } from './state/settings';

export type Theme = 'light' | 'dark';
export type Motion = 'reduce' | 'allow';

/** The paper colour of each theme, for the browser's theme-color. Matches --color-paper. */
export const THEME_COLORS: Record<Theme, string> = { light: '#f3ede2', dark: '#17140f' };

export const DARK_QUERY = '(prefers-color-scheme: dark)';
export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

export interface DevicePreferences {
  prefersDark: boolean;
  prefersReducedMotion: boolean;
}

export const resolveTheme = (pref: ThemePreference, prefersDark: boolean): Theme =>
  pref === 'system' ? (prefersDark ? 'dark' : 'light') : pref;

export const resolveMotion = (pref: MotionPreference, prefersReducedMotion: boolean): Motion =>
  pref === 'system' ? (prefersReducedMotion ? 'reduce' : 'allow') : pref;

export function applyAppearance(settings: Settings, device: DevicePreferences, doc: Document = document) {
  const theme = resolveTheme(settings.theme, device.prefersDark);
  doc.documentElement.dataset.theme = theme;
  doc.documentElement.dataset.motion = resolveMotion(settings.motion, device.prefersReducedMotion);
  doc.documentElement.dataset.textSize = settings.textSize;
  doc.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', THEME_COLORS[theme]));
}

/** Whether nonessential motion is off right now, for motion started from script. */
export const motionReduced = (doc: Document = document) => doc.documentElement.dataset.motion === 'reduce';

/**
 * Keeps the page's appearance in step with the preferences and, for "Match device", with the
 * device's own settings while the app is open. Returns a function that stops it.
 */
export function syncAppearance(win: Window = window): () => void {
  // matchMedia is missing in some environments (older embedded browsers, jsdom).
  const query = (q: string) => (typeof win.matchMedia === 'function' ? win.matchMedia(q) : null);
  const dark = query(DARK_QUERY);
  const reduced = query(REDUCED_MOTION_QUERY);
  const apply = () =>
    applyAppearance(settingsStore.get(), { prefersDark: !!dark?.matches, prefersReducedMotion: !!reduced?.matches }, win.document);

  apply();
  const unsubscribe = settingsStore.subscribe(apply);
  dark?.addEventListener('change', apply);
  reduced?.addEventListener('change', apply);
  return () => {
    unsubscribe();
    dark?.removeEventListener('change', apply);
    reduced?.removeEventListener('change', apply);
  };
}
