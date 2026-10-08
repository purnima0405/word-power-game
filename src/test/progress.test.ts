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

  it('an unlocked but unimported session is reported as unavailable', () => {
    completeSession('s01', result);
    completeSession('s02', result);
    expect(sessionStatus(progressStore.get(), 3)).toBe('unavailable');
    expect(currentSessionNumber(progressStore.get())).toBe(3);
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
