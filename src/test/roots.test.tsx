import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../App';
import { content } from '../content';
import type { SessionResult } from '../engine/scoring';
import { availableRoots, completeSession, markSeen, progressStore, startRun, unlockedWordIds } from '../state/progress';

const result = { mastery: 80 } as SessionResult;
/** Complete Sessions 1–n, in order, as the journey does. */
const through = (n: number) => {
  for (let i = 1; i <= n; i++) completeSession(content.sessionByNumber(i)!.id, result);
};
const ids = () => availableRoots(progressStore.get()).map((r) => r.root.id);
const familyOf = (rootId: string) => availableRoots(progressStore.get()).find((r) => r.root.id === rootId)?.family.map((w) => w.id);
const sessionOf = (n: number) => content.sessionByNumber(n)!;

beforeEach(() => progressStore.reset());

describe('available roots', () => {
  it('none before any progress', () => {
    expect(availableRoots(progressStore.get())).toEqual([]);
  });

  it('none after Session 1, which teaches no roots; Session 2’s roots stay hidden until it is met', () => {
    through(1);
    expect(sessionOf(1).rootIds).toEqual([]);
    expect(ids()).toEqual([]);
    expect(ids()).not.toContain('ego');
  });

  it('a session in progress with no word met yet reveals nothing', () => {
    through(1);
    startRun('s02', 1);
    expect(ids()).toEqual([]);
  });

  it('a session in progress counts once one of its own words is met', () => {
    through(1);
    startRun('s02', 1);
    markSeen(['ego']);
    expect(ids()).toEqual(sessionOf(2).rootIds);
    // The family: earlier words, plus only the Session 2 word met so far.
    expect(familyOf('ego')).toEqual(['egoist', 'egotist', 'ego']);
    expect(familyOf('alter')).toEqual(['altruist']);
  });

  it('Session 2 complete: its roots, with their full reached families, in book order', () => {
    through(2);
    expect(ids()).toEqual(['ego', 'alter']);
    expect(familyOf('ego')).toEqual(content.root('ego').wordIds);
  });

  it('a family spanning several sessions shows only the words reached', () => {
    through(3);
    // verto: introvert, extrovert, ambivert (S1) · versatile (S32) · versatility (S36).
    expect(content.root('verto').wordIds).toEqual(expect.arrayContaining(['versatile', 'versatility']));
    expect(familyOf('verto')).toEqual(['introvert', 'extrovert', 'ambivert']);
  });

  it('a reached root may have no visible words: none in the book, or all of them ahead', () => {
    through(10);
    expect(content.root('pedis').wordIds).toEqual([]);
    expect(familyOf('pedis')).toEqual([]);
    // tele- is taught in Session 10; its words come in Session 16.
    expect(content.root('tele-prefix').wordIds.length).toBeGreaterThan(0);
    expect(familyOf('tele-prefix')).toEqual([]);
  });

  it('roots that share a spelling stay distinct by id', () => {
    through(26);
    const ins = availableRoots(progressStore.get()).filter((r) => r.root.value === 'in-');
    expect(ins.map((r) => r.root.id)).toEqual(['in-prefix', 'in-negative', 'in-into-prefix', 'in-into']);
    expect(new Set(ins.map((r) => r.root.meaning)).size).toBeGreaterThan(1);
  });

  it('never names a root or word from a session ahead, at any point in the book', () => {
    for (let n = 0; n <= content.totalSessions; n++) {
      for (const partway of [false, true]) {
        progressStore.reset();
        through(n);
        // Optionally partway into the next session: one of its own words met.
        const next = content.sessionByNumber(n + 1);
        const met = partway && !!next?.wordIds.length;
        if (met) markSeen([next!.wordIds[0]]);
        const p = progressStore.get();
        const unlocked = new Set(unlockedWordIds(p));
        const limit = met ? n + 1 : n;
        for (const { root, family } of availableRoots(p)) {
          expect(content.session(root.sessionId)!.number).toBeLessThanOrEqual(limit);
          for (const w of family) {
            expect(unlocked.has(w.id)).toBe(true);
            expect(root.wordIds).toContain(w.id);
            expect(content.sessionOfWord(w.id).number).toBeLessThanOrEqual(limit);
          }
        }
      }
    }
  });
});

describe('available roots agree with the Word Map', () => {
  // jsdom has no matchMedia; the map asks it whether to scroll a phone's inline entry into view.
  beforeEach(() => {
    window.matchMedia = ((q: string) => ({ matches: q.includes('min-width'), addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  });
  afterEach(() => Reflect.deleteProperty(window, 'matchMedia'));

  // The map draws a family only when it has a visible word; the selector also keeps empty ones.
  it.each([
    ['Session 1 complete', () => through(1)],
    ['Session 2 begun, one word met', () => (through(1), markSeen(['egocentric']))],
    ['Sessions 1–3 complete', () => through(3)],
    ['Sessions 1–10 complete', () => through(10)],
  ])('%s', (_, setUp) => {
    setUp();
    render(
      <MemoryRouter initialEntries={['/map']}>
        <AppRoutes />
      </MemoryRouter>,
    );
    const drawn = screen.queryAllByRole('figure').map((f) => f.getAttribute('aria-label'));
    const expected = availableRoots(progressStore.get())
      .filter((r) => r.family.length > 0)
      .map((r) => `${r.root.value}: ${r.root.meaning}`);
    expect(drawn).toEqual(expected);
  });
});
