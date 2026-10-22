import { content } from '../content';
import {
  completeSession,
  currentSessionNumber,
  progressStore,
  recordWordResult,
  sessionStatus,
  unlockedWordIds,
  weakWordIds,
} from '../state/progress';
import type { SessionResult } from '../engine/scoring';

const result = { mastery: 80 } as SessionResult;

beforeEach(() => progressStore.reset());

describe('journey', () => {
  it('starts at Session 1 with everything else locked', () => {
    const p = progressStore.get();
    expect(currentSessionNumber(p)).toBe(1);
    expect(sessionStatus(p, 1)).toBe('current');
    expect(sessionStatus(p, 2)).toBe('locked');
    expect(unlockedWordIds(p)).toEqual([]);
  });

  it('completing a session unlocks exactly the next one', () => {
    completeSession('s01', result);
    const p = progressStore.get();
    expect(sessionStatus(p, 1)).toBe('completed');
    expect(sessionStatus(p, 2)).toBe('current');
    expect(sessionStatus(p, 3)).toBe('locked');
    expect(unlockedWordIds(p)).toEqual(content.sessionByNumber(1)!.wordIds);
  });

  it('after the last imported session, the next one is unavailable (or the book is finished)', () => {
    content.sessions.forEach((s) => completeSession(s.id, result));
    const next = content.sessions.length + 1;
    if (next <= content.totalSessions) {
      expect(sessionStatus(progressStore.get(), next)).toBe('unavailable');
      expect(currentSessionNumber(progressStore.get())).toBe(next);
    } else {
      expect(content.sessions.every((s) => sessionStatus(progressStore.get(), s.number) === 'completed')).toBe(true);
    }
  });

  it('replaying keeps the best mastery and never re-locks', () => {
    completeSession('s01', { mastery: 90 } as SessionResult);
    completeSession('s01', { mastery: 40 } as SessionResult);
    const p = progressStore.get();
    expect(p.sessions.s01.bestMastery).toBe(90);
    expect(p.sessions.s01.plays).toBe(2);
    expect(sessionStatus(p, 2)).toBe('current');
  });

  it('persists to localStorage', () => {
    completeSession('s01', result);
    expect(JSON.parse(localStorage.getItem('wpme.progress.v1')!).sessions.s01.completed).toBe(true);
  });
});

describe('unreadable saved progress', () => {
  // Saved progress is read once, when the module loads, so each case loads a fresh copy.
  async function loadWith(saved: string) {
    localStorage.setItem('wpme.progress.v1', saved);
    vi.resetModules();
    return import('../state/progress');
  }
  const storedValues = () => Object.keys(localStorage).map((k) => localStorage.getItem(k));

  afterEach(() => vi.restoreAllMocks());

  it.each([
    ['corrupt JSON', '{"version":1,"sessions":{"s01":'],
    ['an unknown version', '{"version":2,"sessions":{"s01":{"completed":true}}}'],
  ])('keeps a copy when it is %s, and the next save does not destroy it', async (_, saved) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fresh = await loadWith(saved);
    expect(fresh.currentSessionNumber(fresh.progressStore.get())).toBe(1);

    fresh.completeSession('s01', result);

    expect(storedValues()).toContain(saved);
    expect(fresh.progressStore.get().sessions.s01.completed).toBe(true);
  });

  it('does not save over it when a copy cannot be kept', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const saved = '{"version":1,"sessions":{"s01":';
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (key !== 'wpme.progress.v1') throw new DOMException('Quota exceeded', 'QuotaExceededError');
      setItem.call(this, key, value);
    });
    const fresh = await loadWith(saved);

    fresh.completeSession('s01', result);

    expect(localStorage.getItem('wpme.progress.v1')).toBe(saved);
    expect(fresh.progressStore.get().sessions.s01.completed).toBe(true);
  });
});

describe('weak words', () => {
  it('a miss marks a word weak; two review hits in a row clear it', () => {
    completeSession('s01', result);
    recordWordResult(['egoist'], false);
    expect(weakWordIds(progressStore.get())).toEqual(['egoist']);
    recordWordResult(['egoist'], true); // outside review: stays weak
    recordWordResult(['egoist'], true, { review: true });
    expect(weakWordIds(progressStore.get())).toEqual(['egoist']);
    recordWordResult(['egoist'], true, { review: true });
    expect(weakWordIds(progressStore.get())).toEqual([]);
  });
});
