import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  DARK_QUERY,
  REDUCED_MOTION_QUERY,
  THEME_COLORS,
  applyAppearance,
  motionReduced,
  resolveMotion,
  resolveTheme,
  syncAppearance,
} from '../appearance';
import { DEFAULT_SETTINGS, SETTINGS_KEY, parseSettings, settingsStore } from '../state/settings';

/** A stand-in for the device's media queries that the test can flip. */
function fakeDevice(initial: { dark?: boolean; reduced?: boolean } = {}) {
  const state = { [DARK_QUERY]: !!initial.dark, [REDUCED_MOTION_QUERY]: !!initial.reduced };
  const listeners = new Map<string, Set<() => void>>();
  const matchMedia = (query: string) => ({
    get matches() {
      return state[query as keyof typeof state] ?? false;
    },
    addEventListener: (_: string, l: () => void) => listeners.set(query, (listeners.get(query) ?? new Set()).add(l)),
    removeEventListener: (_: string, l: () => void) => listeners.get(query)?.delete(l),
  });
  return {
    matchMedia: matchMedia as unknown as Window['matchMedia'],
    set(query: keyof typeof state, value: boolean) {
      state[query] = value;
      listeners.get(query)?.forEach((l) => l());
    },
  };
}

const root = document.documentElement;
const themeColors = () => [...document.querySelectorAll('meta[name="theme-color"]')].map((m) => m.getAttribute('content'));

beforeEach(() => {
  document.head.innerHTML =
    '<meta name="theme-color" content="#f3ede2" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#17140f" media="(prefers-color-scheme: dark)">';
  settingsStore.reset();
});
afterEach(() => {
  delete root.dataset.theme;
  delete root.dataset.motion;
  Reflect.deleteProperty(window, 'matchMedia');
});

describe('resolving preferences', () => {
  it.each([
    ['system', false, 'light'],
    ['system', true, 'dark'],
    ['light', true, 'light'],
    ['dark', false, 'dark'],
  ] as const)('theme %s with a dark device = %s → %s', (pref, dark, theme) => {
    expect(resolveTheme(pref, dark)).toBe(theme);
  });

  it.each([
    ['system', false, 'allow'],
    ['system', true, 'reduce'],
    ['reduce', false, 'reduce'],
    ['allow', true, 'allow'],
  ] as const)('motion %s with a reduced-motion device = %s → %s', (pref, reduced, motion) => {
    expect(resolveMotion(pref, reduced)).toBe(motion);
  });
});

describe('syncAppearance', () => {
  it('Match device follows the device, including changes while the app is open', () => {
    const device = fakeDevice({ dark: false });
    window.matchMedia = device.matchMedia;
    const stop = syncAppearance();
    expect(root.dataset.theme).toBe('light');
    expect(themeColors()).toEqual([THEME_COLORS.light, THEME_COLORS.light]);

    device.set(DARK_QUERY, true);
    expect(root.dataset.theme).toBe('dark');
    expect(themeColors()).toEqual([THEME_COLORS.dark, THEME_COLORS.dark]);
    stop();
  });

  it('a chosen theme overrides the device and ignores its changes', () => {
    const device = fakeDevice({ dark: true });
    window.matchMedia = device.matchMedia;
    const stop = syncAppearance();
    settingsStore.reset({ ...DEFAULT_SETTINGS, theme: 'light' });
    expect(root.dataset.theme).toBe('light');
    device.set(DARK_QUERY, false);
    device.set(DARK_QUERY, true);
    expect(root.dataset.theme).toBe('light');

    settingsStore.reset({ ...DEFAULT_SETTINGS, theme: 'dark' });
    device.set(DARK_QUERY, false);
    expect(root.dataset.theme).toBe('dark');
    expect(themeColors()).toEqual([THEME_COLORS.dark, THEME_COLORS.dark]);
    stop();
  });

  it('reduced motion follows the device, or the learner’s choice either way', () => {
    const device = fakeDevice({ reduced: true });
    window.matchMedia = device.matchMedia;
    const stop = syncAppearance();
    expect(root.dataset.motion).toBe('reduce');
    expect(motionReduced()).toBe(true);
    device.set(REDUCED_MOTION_QUERY, false);
    expect(root.dataset.motion).toBe('allow');

    settingsStore.reset({ ...DEFAULT_SETTINGS, motion: 'reduce' });
    expect(motionReduced()).toBe(true);
    settingsStore.reset({ ...DEFAULT_SETTINGS, motion: 'allow' });
    device.set(REDUCED_MOTION_QUERY, true);
    expect(motionReduced()).toBe(false);
    stop();
  });

  it('stops following once stopped', () => {
    const device = fakeDevice();
    window.matchMedia = device.matchMedia;
    syncAppearance()();
    device.set(DARK_QUERY, true);
    settingsStore.reset({ ...DEFAULT_SETTINGS, motion: 'reduce' });
    expect(root.dataset.theme).toBe('light');
    expect(root.dataset.motion).toBe('allow');
  });

  it('works without matchMedia, treating the device as light with motion allowed', () => {
    const stop = syncAppearance();
    expect(root.dataset.theme).toBe('light');
    expect(root.dataset.motion).toBe('allow');
    stop();
  });
});

describe('the pre-paint script in index.html', () => {
  const html = readFileSync(join(import.meta.dirname, '../../index.html'), 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)![1];
  const runScript = () => new Function(script)();

  it('comes before the app and reads the settings key', () => {
    expect(html.indexOf('<script>')).toBeLessThan(html.indexOf('src="/src/main.tsx"'));
    expect(script).toContain(`'${SETTINGS_KEY}'`);
    expect(script).toContain(THEME_COLORS.light);
    expect(script).toContain(THEME_COLORS.dark);
  });

  const stored = [
    null,
    '{"version":1,"theme":"dark","motion":"reduce"}',
    '{"version":1,"theme":"dark","textSize":"large"}',
    '{"version":1,"textSize":"huge"}',
    '{"version":1,"theme":"light","motion":"allow"}',
    '{"version":1,"theme":"sepia","motion":"fast"}',
    '{"version":1,"theme":"system","motion":"system"}',
    '{"version":2,"theme":"dark"}',
    '{"version":1,"theme":',
    'null',
    '[1]',
  ];
  const devices = [
    { dark: false, reduced: false },
    { dark: true, reduced: true },
  ];

  it.each(stored.flatMap((raw) => devices.map((device) => [raw, device] as const)))(
    'agrees with the app for stored %s on device %o',
    (raw, device) => {
      if (raw !== null) localStorage.setItem(SETTINGS_KEY, raw);
      window.matchMedia = fakeDevice(device).matchMedia;

      runScript();
      const fromScript = { theme: root.dataset.theme, motion: root.dataset.motion, textSize: root.dataset.textSize, colors: themeColors() };

      delete root.dataset.theme;
      delete root.dataset.motion;
      delete root.dataset.textSize;
      const settings = (raw !== null && parseSettings(raw)) || DEFAULT_SETTINGS;
      applyAppearance(settings, { prefersDark: device.dark, prefersReducedMotion: device.reduced });
      expect(fromScript).toEqual({ theme: root.dataset.theme, motion: root.dataset.motion, textSize: root.dataset.textSize, colors: themeColors() });
    },
  );

  it('does not fail when storage cannot be read', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('Access denied', 'SecurityError');
    });
    expect(runScript).not.toThrow();
    expect(root.dataset.theme).toBe('light');
    vi.restoreAllMocks();
  });
});

describe('index.css', () => {
  const css = readFileSync(join(import.meta.dirname, '../index.css'), 'utf8');

  it('keys the dark colours and reduced motion on the resolved attributes, not on media queries', () => {
    expect(css).toContain(":root[data-theme='dark'] {");
    expect(css).toContain(":root[data-motion='reduce'] *");
    expect(css).toContain(":root[data-text-size='large'] {");
    // A media query would override the learner's explicit choice.
    expect(css).not.toMatch(/@media\s*\(prefers-(color-scheme|reduced-motion)/);
  });
});
