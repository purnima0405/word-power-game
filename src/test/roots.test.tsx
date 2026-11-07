import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../App';
import { WordDetail } from '../components/WordDetail';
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
  }, 20_000); // 96 points in the book; slow when the suite runs in parallel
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
    ['Sessions 1–2 complete, Session 3 not begun', () => through(2)],
    ['Sessions 1–3 complete', () => through(3)],
    ['Sessions 1–10 complete', () => through(10)],
    ['Sessions 1–15 complete', () => through(15)],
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

describe('a word’s entry on the Word Map names only available roots', () => {
  beforeEach(() => {
    window.matchMedia = ((q: string) => ({ matches: q.includes('min-width'), addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  });
  afterEach(() => Reflect.deleteProperty(window, 'matchMedia'));

  /** Open the map in its list view, where each word's button is named by the word alone. */
  async function openMap() {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/map']}>
        <AppRoutes />
      </MemoryRouter>,
    );
    await user.click(within(screen.getByRole('group', { name: 'View' })).getByRole('button', { name: 'List' }));
    return user;
  }
  /** The open entries: the phone's inline one and the desktop margin's, which must agree. */
  const entries = () => screen.getAllByText('The entry').map((e) => e.parentElement!);
  /** The roots an entry points to: "In the family of …". */
  const familiesNamed = (entry: HTMLElement) => {
    const line = [...entry.querySelectorAll('p')].find((p) => p.textContent!.startsWith('In the famil'));
    return line ? within(line).getAllByRole('button').map((b) => b.textContent) : [];
  };
  /** The roots in the entry's etymology brackets: "[alter other + ego I, self]". */
  const bracketed = (entry: HTMLElement) => {
    const line = [...entry.querySelectorAll('p')].find((p) => p.textContent!.startsWith('['));
    return line ? [...line.querySelectorAll('b')].map((b) => b.textContent) : [];
  };
  async function select(user: ReturnType<typeof userEvent.setup>, wordId: string) {
    await user.click(screen.getAllByRole('button', { name: content.word(wordId).word })[0]);
    const named = entries().map(familiesNamed);
    expect(named[0]).toEqual(named[1]);
    return { families: named[0], brackets: bracketed(entries()[0]) };
  }
  /** What the entry should name: the available roots whose family holds the word, in book order. */
  const expectedFamilies = (wordId: string) => {
    const available = new Set(availableRoots(progressStore.get()).map((r) => r.root.id));
    return content
      .roots()
      .filter((r) => available.has(r.id) && r.wordIds.includes(wordId))
      .map((r) => r.value);
  };

  it('names no root from a session not yet begun', async () => {
    through(1);
    const user = await openMap();
    // ego is taught in Session 2, which has not begun.
    expect(content.root('ego').wordIds).toContain('egoist');
    expect((await select(user, 'egoist')).families).toEqual([]);
  });

  it('names a root once its teaching session is reached', async () => {
    through(1);
    markSeen(['ego']); // Session 2 under way
    const user = await openMap();
    // -ist (Session 3) stays unnamed.
    expect((await select(user, 'egoist')).families).toEqual(['ego']);
  });

  it('names each available root of a word built on several', async () => {
    through(3);
    const user = await openMap();
    const { families, brackets } = await select(user, 'ambidextrous');
    expect(families).toEqual(expect.arrayContaining(['ambi-', 'dexter', '-ous']));
    expect(families).toEqual(expectedFamilies('ambidextrous'));
    expect(brackets).toEqual(['ambi-', 'dexter', '-ous']);
  });

  it('keeps roots that share a spelling apart, and names one only once it is reached', async () => {
    // incorrigible (Session 14) is built on in- (negative), taught in Session 15; Session 13 has another in-.
    through(14);
    let user = await openMap();
    expect(availableRoots(progressStore.get()).map((r) => r.root.id)).toContain('in-prefix');
    expect((await select(user, 'incorrigible')).families).toEqual([]);

    cleanup();
    progressStore.reset();
    through(15);
    user = await openMap();
    const { families } = await select(user, 'incorrigible');
    expect(families.filter((v) => v === 'in-')).toHaveLength(1);
    expect(families).toEqual(expectedFamilies('incorrigible'));
    // The in- it points to is the negative prefix of Session 15, not Session 13's in-.
    await user.click(within(entries()[1]).getByRole('button', { name: 'in-' }));
    expect(screen.queryAllByText('The entry')).toEqual([]);
    for (const heading of screen.getAllByText(/^Root ·/)) {
      expect(heading).toHaveTextContent(/Session 15$/);
      expect(within(heading.parentElement!).getByText(content.root('in-negative').meaning)).toBeInTheDocument();
    }
  });

  it.each([
    ['Sessions 1–2 complete, Session 3 not begun', () => through(2)],
    ['Session 3 under way', () => (through(2), markSeen([sessionOf(3).wordIds[0]]))],
  ])('every word’s entry agrees with the selector: %s', async (_, setUp) => {
    setUp();
    const user = await openMap();
    const unlocked = unlockedWordIds(progressStore.get());
    const available = new Set(availableRoots(progressStore.get()).map((r) => r.root.value));
    expect(new Set(unlocked.map((id) => content.word(id).word)).size).toBe(unlocked.length); // spellings name one word each
    for (const id of unlocked) {
      const { families, brackets } = await select(user, id);
      expect(families).toEqual(expectedFamilies(id));
      for (const v of brackets) expect(available).toContain(v);
    }
  });
});

/**
 * Every place the old entry rule leaked: Sessions 1–n complete, Session n+1 not begun, and a word
 * already met that belongs to a root Session n+1 teaches. The entry used to name that root.
 */
const leaks = content.sessions.flatMap((s) => {
  const met = new Set(content.wordsThrough(s.number - 1).map((w) => w.id));
  return content.rootsOf(s).flatMap((root) => root.wordIds.filter((id) => met.has(id)).map((wordId) => ({ n: s.number - 1, wordId, rootId: root.id })));
});
const leakStates = [...new Set(leaks.map((l) => l.n))].map(
  (n) => [`${n === 1 ? 'Session 1' : `Sessions 1–${n}`} complete, Session ${n + 1} not begun`, n, leaks.filter((l) => l.n === n)] as const,
);

describe('regression: a word’s entry never names a root from the session not yet begun', () => {
  beforeEach(() => {
    window.matchMedia = ((q: string) => ({ matches: q.includes('min-width'), addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  });
  afterEach(() => Reflect.deleteProperty(window, 'matchMedia'));

  it('the book has 138 such cases, across 29 points in the journey', () => {
    expect(leaks).toHaveLength(138);
    expect(leakStates).toHaveLength(29);
  });

  it.each(leakStates)(
    '%s',
    async (_, n, cases) => {
      through(n);
      const p = progressStore.get();
      const available = new Set(availableRoots(p).map((r) => r.root.id));
      for (const { rootId } of cases) expect(available).not.toContain(rootId);
      const unlocked = unlockedWordIds(p);
      // A word the book lists twice (gynecologist, and again in Chapter 4) is one button per spelling.
      const expectedFor = (wordId: string) =>
        unlocked
          .filter((id) => content.word(id).word === content.word(wordId).word)
          .map((id) =>
            content
              .roots()
              .filter((r) => available.has(r.id) && r.wordIds.includes(id))
              .map((r) => r.value),
          );

      render(
        <MemoryRouter initialEntries={['/map']}>
          <AppRoutes />
        </MemoryRouter>,
      );
      fireEvent.click(within(screen.getByRole('group', { name: 'View' })).getByRole('button', { name: 'List' }));
      for (const wordId of new Set(cases.map((c) => c.wordId))) {
        // Show only a session where the word is drawn (in a family, else loose under its own
        // session), so each selection redraws a small map.
        const drawnIn = availableRoots(p).find((r) => r.family.some((w) => w.id === wordId))?.root.sessionId ?? content.word(wordId).sessionId;
        fireEvent.change(screen.getByRole('combobox', { name: 'Show' }), { target: { value: drawnIn } });
        fireEvent.click(screen.getAllByRole('button', { name: content.word(wordId).word })[0]);
        for (const entry of screen.getAllByText('The entry').map((e) => e.parentElement!)) {
          const line = [...entry.querySelectorAll('p')].find((el) => el.textContent!.startsWith('In the famil'));
          const named = line ? within(line).getAllByRole('button').map((b) => b.textContent) : [];
          expect(expectedFor(wordId)).toContainEqual(named);
        }
      }
    },
    30_000,
  );
});

describe('WordDetail names only the roots it is given', () => {
  const bracketed = () => {
    const line = screen.queryByText((_, el) => el?.tagName === 'P' && el.textContent!.startsWith('['));
    return line ? [...line.querySelectorAll('b')].map((b) => b.textContent) : [];
  };

  it('without a restriction, every root reached by `upto`', () => {
    render(<WordDetail word={content.word('alter-ego')} upto={2} />);
    expect(bracketed()).toEqual(['alter', 'ego']);
  });

  it('leaves out a root that is not available', () => {
    render(<WordDetail word={content.word('alter-ego')} upto={2} rootIds={new Set(['alter'])} />);
    expect(bracketed()).toEqual(['alter']);
  });

  it('shows no brackets when none of its roots is available', () => {
    render(<WordDetail word={content.word('alter-ego')} upto={2} rootIds={new Set()} />);
    expect(bracketed()).toEqual([]);
    expect(screen.getByText(content.word('alter-ego').definition)).toBeInTheDocument();
  });
});
