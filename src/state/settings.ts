/**
 * Display preferences, persisted in localStorage under their own key. They are kept apart from
 * learner progress on purpose: a broken preference can never put learning data at risk.
 *
 * Defaults reproduce the app as it behaved before preferences existed: follow the device for
 * colours and motion, show keyboard hints and the pronunciation button, standard text size.
 * The daily goal starts at 15 minutes, the middle of the choices.
 */
import { useSyncExternalStore } from 'react';

export const SETTINGS_KEY = 'wpme.settings.v1';

export const THEMES = ['system', 'light', 'dark'] as const;
export const MOTIONS = ['system', 'reduce', 'allow'] as const;
export const VISIBILITY = ['show', 'hide'] as const;
export const TEXT_SIZES = ['standard', 'large'] as const;
/** Minutes of active learning a day. A line on the Progress chart, never a streak. */
export const DAILY_GOALS = [10, 15, 20, 30] as const;

export type ThemePreference = (typeof THEMES)[number];
export type MotionPreference = (typeof MOTIONS)[number];
export type Visibility = (typeof VISIBILITY)[number];
export type TextSize = (typeof TEXT_SIZES)[number];
export type DailyGoal = (typeof DAILY_GOALS)[number];

export interface Settings {
  theme: ThemePreference;
  motion: MotionPreference;
  keyboardHints: Visibility;
  pronunciation: Visibility;
  textSize: TextSize;
  dailyGoal: DailyGoal;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  theme: 'system',
  motion: 'system',
  keyboardHints: 'show',
  pronunciation: 'show',
  textSize: 'standard',
  dailyGoal: 15,
};

const ALLOWED: { [K in keyof Settings]: readonly Settings[K][] } = {
  theme: THEMES,
  motion: MOTIONS,
  keyboardHints: VISIBILITY,
  pronunciation: VISIBILITY,
  textSize: TEXT_SIZES,
  dailyGoal: DAILY_GOALS,
};

interface StoredSettings extends Settings {
  version: 1;
}

/**
 * Reads a stored document. Returns null when the document as a whole is unusable (not JSON, not
 * an object, or another version). Within a usable document, each invalid preference falls back to
 * its default on its own, so one bad value never discards the others.
 */
export function parseSettings(raw: string): Settings | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
  const doc = parsed as Record<string, unknown>;
  if (doc.version !== 1) return null;
  const settings = { ...DEFAULT_SETTINGS };
  for (const key of Object.keys(ALLOWED) as (keyof Settings)[]) {
    const value = doc[key];
    if ((ALLOWED[key] as readonly unknown[]).includes(value)) (settings as Record<keyof Settings, unknown>)[key] = value;
  }
  return settings;
}

/** Set when stored settings couldn't be read or copied aside: they must not be saved over. */
let keepStoredSettings = false;

function backupKey() {
  const base = `${SETTINGS_KEY}.unreadable-${Date.now()}`;
  let key = base;
  for (let n = 2; localStorage.getItem(key) !== null; n++) key = `${base}-${n}`;
  return key;
}

function load(): Settings {
  let raw: string | null;
  try {
    raw = localStorage.getItem(SETTINGS_KEY);
  } catch {
    return { ...DEFAULT_SETTINGS }; // storage unavailable (private mode)
  }
  if (raw === null) return { ...DEFAULT_SETTINGS };
  const parsed = parseSettings(raw);
  if (parsed) return parsed;

  // Keep the unreadable original, as for progress: the first save would otherwise overwrite it.
  try {
    const key = backupKey();
    localStorage.setItem(key, raw);
    console.warn(`Saved settings could not be read; the original was kept under "${key}".`);
  } catch {
    keepStoredSettings = true;
    console.warn('Saved settings could not be read or copied; they are left untouched and changes will not be saved.');
  }
  return { ...DEFAULT_SETTINGS };
}

let state: Settings = load();
const listeners = new Set<() => void>();

/** Applies `next` for this tab and tries to save it. Returns whether it was saved. */
function commit(next: Settings): boolean {
  state = next;
  let saved = false;
  if (!keepStoredSettings) {
    try {
      const doc: StoredSettings = { version: 1, ...state };
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(doc));
      saved = true;
    } catch {
      /* storage unavailable or full — the preference still applies for this tab */
    }
  }
  listeners.forEach((l) => l());
  return saved;
}

export const settingsStore = {
  get: () => state,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  /** Test helper. */
  reset(next: Settings = DEFAULT_SETTINGS) {
    commit({ ...next });
  },
};

/** Changes preferences. They apply immediately; the result says whether they were also saved. */
export function updateSettings(patch: Partial<Settings>): boolean {
  return commit({ ...state, ...patch });
}

export function useSettings() {
  return useSyncExternalStore(settingsStore.subscribe, settingsStore.get, settingsStore.get);
}
