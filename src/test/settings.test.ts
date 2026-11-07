import { DEFAULT_SETTINGS, SETTINGS_KEY, parseSettings } from '../state/settings';

// Settings are read once, when the module loads, so each case loads a fresh copy.
async function loadWith(saved?: string) {
  if (saved !== undefined) localStorage.setItem(SETTINGS_KEY, saved);
  vi.resetModules();
  return import('../state/settings');
}
const backups = () => Object.keys(localStorage).filter((k) => k.startsWith(`${SETTINGS_KEY}.unreadable-`));
const stored = () => JSON.parse(localStorage.getItem(SETTINGS_KEY)!);

afterEach(() => vi.restoreAllMocks());

describe('settings defaults', () => {
  it('match the app before preferences existed: follow the device, show hints and pronunciation, standard text', () => {
    expect(DEFAULT_SETTINGS).toEqual({
      theme: 'system',
      motion: 'system',
      keyboardHints: 'show',
      pronunciation: 'show',
      textSize: 'standard',
      dailyGoal: 15,
    });
  });

  it('apply when nothing is saved, without writing anything', async () => {
    const fresh = await loadWith();
    expect(fresh.settingsStore.get()).toEqual(DEFAULT_SETTINGS);
    expect(localStorage.length).toBe(0);
  });
});

describe('settings persistence', () => {
  it('saves a change under its own key and reads it back on the next visit', async () => {
    const first = await loadWith();
    expect(first.updateSettings({ theme: 'dark', keyboardHints: 'hide' })).toBe(true);
    expect(stored()).toEqual({ version: 1, ...DEFAULT_SETTINGS, theme: 'dark', keyboardHints: 'hide' });

    const next = await loadWith();
    expect(next.settingsStore.get()).toEqual({ ...DEFAULT_SETTINGS, theme: 'dark', keyboardHints: 'hide' });
  });

  it('never touches saved progress', async () => {
    localStorage.setItem('wpme.progress.v1', '{"version":1}');
    const fresh = await loadWith();
    fresh.updateSettings({ theme: 'light' });
    expect(localStorage.getItem('wpme.progress.v1')).toBe('{"version":1}');
  });

  it('notifies subscribers of a change', async () => {
    const fresh = await loadWith();
    const listener = vi.fn();
    fresh.settingsStore.subscribe(listener);
    fresh.updateSettings({ motion: 'reduce' });
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe('parseSettings', () => {
  it('keeps every valid preference and resets only the invalid ones', () => {
    const raw = JSON.stringify({ version: 1, theme: 'sepia', motion: 'reduce', keyboardHints: 7, pronunciation: 'hide', textSize: 'large', dailyGoal: 25 });
    expect(parseSettings(raw)).toEqual({ ...DEFAULT_SETTINGS, motion: 'reduce', pronunciation: 'hide', textSize: 'large' });
  });

  it('accepts only the offered daily goals, as numbers', () => {
    expect(parseSettings('{"version":1,"dailyGoal":30}')!.dailyGoal).toBe(30);
    expect(parseSettings('{"version":1,"dailyGoal":"30"}')!.dailyGoal).toBe(15);
  });

  it('fills in preferences the document does not mention, and ignores unknown ones', () => {
    expect(parseSettings('{"version":1,"theme":"light","fontSize":"huge"}')).toEqual({ ...DEFAULT_SETTINGS, theme: 'light' });
  });

  it.each([
    ['corrupt JSON', '{"version":1,"theme":'],
    ['not an object', '"dark"'],
    ['null', 'null'],
    ['an array', '[1]'],
    ['no version', '{"theme":"dark"}'],
    ['an unknown version', '{"version":2,"theme":"dark"}'],
  ])('rejects a whole document that is %s', (_, raw) => {
    expect(parseSettings(raw)).toBeNull();
  });
});

describe('unreadable saved settings', () => {
  beforeEach(() => vi.spyOn(console, 'warn').mockImplementation(() => {}));

  it('recovers field by field without keeping a copy when the document itself is sound', async () => {
    const fresh = await loadWith('{"version":1,"theme":"sepia","motion":"allow"}');
    expect(fresh.settingsStore.get()).toEqual({ ...DEFAULT_SETTINGS, motion: 'allow' });
    expect(backups()).toEqual([]);
  });

  it.each([
    ['corrupt JSON', '{"version":1,"theme":'],
    ['an unknown version', '{"version":2,"theme":"dark"}'],
  ])('keeps a copy when it is %s, and the next save does not destroy it', async (_, saved) => {
    const fresh = await loadWith(saved);
    expect(fresh.settingsStore.get()).toEqual(DEFAULT_SETTINGS);

    expect(fresh.updateSettings({ theme: 'light' })).toBe(true);

    expect(backups().map((k) => localStorage.getItem(k))).toEqual([saved]);
    expect(stored().theme).toBe('light');
  });

  it('gives each copy its own name, even within the same millisecond', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(1000);
    localStorage.setItem(`${SETTINGS_KEY}.unreadable-1000`, 'an earlier copy');
    await loadWith('not json');
    expect(localStorage.getItem(`${SETTINGS_KEY}.unreadable-1000`)).toBe('an earlier copy');
    expect(localStorage.getItem(`${SETTINGS_KEY}.unreadable-1000-2`)).toBe('not json');
  });

  it('does not save over it when a copy cannot be kept, and says the change was not saved', async () => {
    const saved = '{"version":1,"theme":';
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (key !== SETTINGS_KEY) throw new DOMException('Quota exceeded', 'QuotaExceededError');
      setItem.call(this, key, value);
    });
    const fresh = await loadWith(saved);

    expect(fresh.updateSettings({ theme: 'dark' })).toBe(false);

    expect(localStorage.getItem(SETTINGS_KEY)).toBe(saved);
    expect(fresh.settingsStore.get().theme).toBe('dark'); // still applies for this visit
  });
});

describe('storage failures', () => {
  it('falls back to the defaults when storage cannot be read', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('Access denied', 'SecurityError');
    });
    const fresh = await loadWith();
    expect(fresh.settingsStore.get()).toEqual(DEFAULT_SETTINGS);
  });

  it('applies a change for this visit but reports it unsaved when storage cannot be written', async () => {
    const fresh = await loadWith();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });
    expect(fresh.updateSettings({ pronunciation: 'hide' })).toBe(false);
    expect(fresh.settingsStore.get().pronunciation).toBe('hide');
  });
});
