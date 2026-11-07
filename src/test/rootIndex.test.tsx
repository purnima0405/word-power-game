import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../App';
import { content } from '../content';
import { localDay } from '../engine/calendar';
import type { SessionResult } from '../engine/scoring';
import { isAffix, isSuffix, matchesFilter, matchesSearch, rootOfTheDay } from '../engine/roots';
import { availableRoots, completeSession, markSeen, progressStore } from '../state/progress';

const result = { mastery: 80 } as SessionResult;
/** Complete Sessions 1–n, in order, as the journey does. */
const through = (n: number) => {
  for (let i = 1; i <= n; i++) completeSession(content.sessionByNumber(i)!.id, result);
};
const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  );
/** The roots the index lists, by the id each entry links to. */
const listed = () =>
  screen
    .queryAllByRole('link')
    .map((a) => a.getAttribute('href')!)
    .filter((h) => /^\/learn\/roots\/[^/]+$/.test(h))
    .map((h) => h.split('/').pop()!);
const indexListed = () => {
  const list = screen.queryByRole('status')?.nextElementSibling;
  return list?.tagName === 'UL' ? within(list as HTMLElement).getAllByRole('link').map((a) => a.getAttribute('href')!.split('/').pop()) : [];
};
const filterButton = (name: RegExp) => within(screen.getByRole('group', { name: 'Filter by origin' })).getByRole('button', { name });

beforeEach(() => progressStore.reset());

describe('origin filters and search', () => {
  it('uses the book’s origins as given, never inferring one', () => {
    const all = content.roots();
    expect(all).toHaveLength(338);
    expect(all.filter((r) => r.origin)).toHaveLength(296);
    expect(all.filter((r) => matchesFilter(r, 'Greek'))).toHaveLength(112);
    expect(all.filter((r) => matchesFilter(r, 'Latin'))).toHaveLength(177);
    // French takes the book's French and Old French (lechier).
    const french = all.filter((r) => matchesFilter(r, 'French'));
    expect(french.map((r) => r.id).sort()).toEqual(['bon', 'cheval', 'droit', 'gauche', 'lechier']);
    expect(new Set(french.map((r) => r.origin))).toEqual(new Set(['French', 'Old French']));
    // Italian, Anglo-Saxon and roots with no origin are listed only under All.
    for (const id of ['ex-prefix', 'tri-prefix', 'dis-prefix', 'anti-prefix', 'un-prefix', 'dilettare', 'lewed']) {
      expect(['Greek', 'Latin', 'French', 'suffix'].filter((f) => matchesFilter(content.root(id), f as never))).toEqual([]);
      expect(matchesFilter(content.root(id), 'all')).toBe(true);
    }
  });

  it('marks a suffix by its spelling: 39 in the book, two of them with an origin too', () => {
    const suffixes = content.roots().filter(isSuffix);
    expect(suffixes).toHaveLength(39);
    expect(suffixes.every((r) => r.id.startsWith('suffix-'))).toBe(true);
    expect(matchesFilter(content.root('suffix-mancy'), 'suffix')).toBe(true);
    expect(matchesFilter(content.root('suffix-mancy'), 'Greek')).toBe(true);
    expect(matchesFilter(content.root('suffix-cide'), 'Latin')).toBe(true);
    expect(isAffix(content.root('ex-prefix'))).toBe(true);
    expect(isSuffix(content.root('ex-prefix'))).toBe(false);
  });

  it('searches the spelling and the meaning, ignoring case and spaces', () => {
    expect(matchesSearch(content.root('dexter'), 'hand')).toBe(true);
    expect(matchesSearch(content.root('manus'), '  HAND ')).toBe(true);
    expect(matchesSearch(content.root('dexter'), 'DEX')).toBe(true);
    expect(matchesSearch(content.root('dexter'), 'foot')).toBe(false);
    expect(matchesSearch(content.root('dexter'), '')).toBe(true);
  });
});

describe('Root of the Day', () => {
  const day1 = new Date(2026, 10, 2, 9, 0);
  const pool = () => availableRoots(progressStore.get());
  /** A day whose fresh pick differs between two levels of progress (so keeping the pick matters). */
  const dayWherePicksDiffer = (early: number, later: number) => {
    for (let d = 1; d <= 365; d++) {
      const date = new Date(2026, 0, d, 9, 0);
      progressStore.reset();
      through(early);
      const a = rootOfTheDay(pool(), date)!.root.id;
      progressStore.reset();
      through(later);
      const b = rootOfTheDay(pool(), date)!;
      progressStore.reset();
      if (a !== b.root.id) return { date, earlyPick: a, laterPick: b.root.id };
    }
    throw new Error('No such day in the year.');
  };

  it('is none before any root is reached', () => {
    through(1);
    expect(rootOfTheDay(pool(), day1)).toBeNull();
  });

  it('is the same all day, by the learner’s own calendar', () => {
    through(10);
    expect(localDay(new Date(2026, 10, 2, 0, 1))).toBe('2026-11-02');
    expect(rootOfTheDay(pool(), new Date(2026, 10, 2, 0, 1))).toEqual(rootOfTheDay(pool(), new Date(2026, 10, 2, 23, 59)));
  });

  it('is always a reached real root with a word met, and varies from day to day', () => {
    through(10);
    const picks = new Set<string>();
    for (let d = 1; d <= 60; d++) {
      const pick = rootOfTheDay(pool(), new Date(2026, 0, d))!;
      expect(pool().map((r) => r.root.id)).toContain(pick.root.id);
      expect(isAffix(pick.root)).toBe(false);
      expect(pick.family.length).toBeGreaterThan(0);
      picks.add(pick.root.id);
    }
    expect(picks.size).toBeGreaterThan(5);
  });

  it('keeps the day’s pick when more roots are reached that day', () => {
    const { date, earlyPick, laterPick } = dayWherePicksDiffer(3, 10);
    through(10);
    expect(rootOfTheDay(pool(), date)!.root.id).toBe(laterPick);
    expect(rootOfTheDay(pool(), date, { day: localDay(date), rootId: earlyPick })!.root.id).toBe(earlyPick);
  });

  it('makes a fresh pick on another day', () => {
    through(10);
    const next = new Date(2026, 10, 3, 9, 0);
    const remembered = { day: localDay(day1), rootId: 'ego' };
    expect(rootOfTheDay(pool(), next, remembered)).toEqual(rootOfTheDay(pool(), next));
  });

  it('makes a fresh pick when the remembered root is no longer eligible', () => {
    through(3);
    const today = localDay(day1);
    // oculus is reached only in Session 5; ego- prefixes aside, an affix never qualifies either.
    for (const rootId of ['oculus', 'suffix-ist', 'no-such-root']) {
      expect(rootOfTheDay(pool(), day1, { day: today, rootId })).toEqual(rootOfTheDay(pool(), day1));
    }
    progressStore.reset();
    expect(rootOfTheDay(pool(), day1, { day: today, rootId: 'ego' })).toBeNull();
  });

  describe('on the index, across a day', () => {
    beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }));
    afterEach(() => vi.useRealTimers());
    const shown = () => {
      const section = screen.queryByRole('region', { name: 'Root of the day' });
      const href = section && within(section).getByRole('link', { name: 'Open the entry' }).getAttribute('href');
      return href ? href.split('/').pop() : null;
    };
    const open = () => {
      const view = renderAt('/learn/roots');
      const id = shown();
      view.unmount();
      return id;
    };

    it('holds all day as roots are reached, changes the next day, and is rechecked after a reset', () => {
      const { date, earlyPick, laterPick } = dayWherePicksDiffer(3, 10);
      vi.setSystemTime(date);
      through(3);
      expect(open()).toBe(earlyPick);

      // Later the same day the learner reaches Session 10: the pick stays.
      through(10);
      vi.setSystemTime(new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 30));
      expect(open()).toBe(earlyPick);

      // The next day: a fresh pick from everything reached.
      const tomorrow = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1, 9, 0);
      vi.setSystemTime(tomorrow);
      expect(open()).toBe(rootOfTheDay(pool(), tomorrow)!.root.id);

      // Progress reset: nothing is reached, so there is none — the remembered root is not shown.
      vi.setSystemTime(date);
      progressStore.reset();
      expect(open()).toBeNull();
      expect(laterPick).not.toBe(earlyPick);
      // Read again to Session 3 that day: only a root eligible now can be shown.
      through(3);
      const after = open();
      expect(pool().some((r) => r.root.id === after && r.family.length > 0)).toBe(true);
    });

    it('a remembered root that is not reached after a reset is replaced the same day', () => {
      const { date, laterPick } = dayWherePicksDiffer(3, 10);
      vi.setSystemTime(date);
      through(10);
      expect(open()).toBe(laterPick);
      progressStore.reset();
      through(3);
      expect(pool().some((r) => r.root.id === laterPick)).toBe(false);
      expect(open()).toBe(rootOfTheDay(pool(), date)!.root.id);
    });
  });
});

describe('the roots index', () => {
  it('before any root is reached, says where roots come from and points to the next session', () => {
    through(1);
    renderAt('/learn/roots');
    expect(screen.getByRole('heading', { name: 'Your first roots will appear here.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /begin session 2/i })).toHaveAttribute('href', '/session/2');
    expect(listed()).toEqual([]);
  });

  it('lists exactly the reached roots, in book order, and nothing from a session ahead', () => {
    through(3);
    renderAt('/learn/roots');
    expect(screen.getByRole('heading', { name: 'The roots' })).toBeInTheDocument();
    expect(indexListed()).toEqual(availableRoots(progressStore.get()).map((r) => r.root.id));
    const reached = new Set(availableRoots(progressStore.get()).map((r) => r.root.id));
    for (const id of listed()) expect(reached).toContain(id);
    expect(screen.getByText(`${338 - reached.size} more roots are taught in the sessions ahead. They join the index as you reach them.`)).toBeInTheDocument();
  });

  it('shows a session in progress once one of its words is met, and marks its roots new', () => {
    through(1);
    markSeen(['ego']);
    renderAt('/learn/roots');
    expect(indexListed()).toEqual(['ego', 'alter']);
    expect(screen.getAllByText('· new')).toHaveLength(2);
  });

  it('shows Root of the Day from the reached roots, with its family so far', () => {
    through(3);
    renderAt('/learn/roots');
    const today = rootOfTheDay(availableRoots(progressStore.get()), new Date())!;
    const section = screen.getByRole('region', { name: 'Root of the day' });
    expect(within(section).getByText(today.root.value, { selector: 'p' })).toBeInTheDocument();
    expect(section).toHaveTextContent(today.root.meaning);
    expect(within(section).getByRole('link', { name: /study this family/i })).toHaveAttribute('href', `/learn/roots/${today.root.id}/study`);
    expect(within(section).getByRole('link', { name: 'Open the entry' })).toHaveAttribute('href', `/learn/roots/${today.root.id}`);
    expect(within(section).getAllByRole('listitem')).toHaveLength(Math.min(8, today.family.length));
  });

  it('searches roots by meaning, and says how many match', async () => {
    through(3);
    const user = userEvent.setup();
    renderAt('/learn/roots');
    await user.type(screen.getByRole('searchbox', { name: 'Search roots' }), 'hand');
    const expected = availableRoots(progressStore.get()).filter((r) => matchesSearch(r.root, 'hand'));
    expect(indexListed()).toEqual(expected.map((r) => r.root.id));
    expect(indexListed()).toContain('dexter');
    expect(screen.getByRole('status')).toHaveTextContent(`${expected.length} of ${availableRoots(progressStore.get()).length} roots`);
  });

  it('filters by origin, saying which filter is on', async () => {
    through(3);
    const user = userEvent.setup();
    renderAt('/learn/roots');
    expect(filterButton(/^All/)).toHaveAttribute('aria-pressed', 'true');
    await user.click(filterButton(/^French/));
    expect(filterButton(/^French/)).toHaveAttribute('aria-pressed', 'true');
    expect(indexListed()).toEqual(['gauche', 'droit']);
    await user.click(filterButton(/^Suffixes/));
    expect(indexListed()).toEqual(['suffix-ist', 'suffix-y', 'suffix-ous', 'suffix-ity']);
    await user.click(filterButton(/^All/));
    expect(indexListed()).toHaveLength(availableRoots(progressStore.get()).length);
  });

  it('a root without an origin appears only under All', async () => {
    through(9); // ex- and tri- are taught in Session 9, with no origin given
    const user = userEvent.setup();
    renderAt('/learn/roots');
    expect(indexListed()).toEqual(expect.arrayContaining(['ex-prefix', 'tri-prefix']));
    for (const f of [/^Greek/, /^Latin/, /^French/, /^Suffixes/]) {
      await user.click(filterButton(f));
      expect(indexListed()).not.toContain('ex-prefix');
      expect(indexListed()).not.toContain('tri-prefix');
    }
  });

  it('says so when nothing matches, and can show everything again', async () => {
    through(3);
    const user = userEvent.setup();
    renderAt('/learn/roots?origin=French');
    await user.type(screen.getByRole('searchbox', { name: 'Search roots' }), 'marriage');
    expect(indexListed()).toEqual([]);
    expect(screen.getByText('No roots match “marriage” among french yet.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show all roots' }));
    expect(screen.getByRole('searchbox', { name: 'Search roots' })).toHaveValue('');
    expect(indexListed()).toHaveLength(availableRoots(progressStore.get()).length);
  });

  it('keeps the search and filter in the address, so coming back restores them', () => {
    through(3);
    renderAt('/learn/roots?q=hand&origin=Latin');
    expect(screen.getByRole('searchbox', { name: 'Search roots' })).toHaveValue('hand');
    expect(filterButton(/^Latin/)).toHaveAttribute('aria-pressed', 'true');
    // dexter, right hand; sinister, left hand. The French gauche and droit are filtered out.
    expect(indexListed()).toEqual(['dexter', 'sinister']);
  });

  it('lists roots that share a spelling separately, each with its own meaning', () => {
    through(26);
    renderAt('/learn/roots?q=in-');
    const ins = ['in-prefix', 'in-negative', 'in-into-prefix', 'in-into'];
    expect(indexListed()).toEqual(expect.arrayContaining(ins));
    for (const id of ins) {
      const link = screen.getAllByRole('link').find((a) => a.getAttribute('href') === `/learn/roots/${id}`)!;
      expect(link).toHaveTextContent(content.root(id).meaning);
    }
  });

  it('is reached from Contents, under Learn', () => {
    through(3);
    renderAt('/learn');
    expect(screen.getByRole('link', { name: /the roots you have reached/i })).toHaveAttribute('href', '/learn/roots');
  });

  it('adds no Roots item to the main navigation', () => {
    renderAt('/learn/roots');
    for (const nav of screen.getAllByRole('navigation', { name: 'Main' })) {
      expect(within(nav).getAllByRole('link').map((a) => a.textContent)).toEqual(['Home', 'Learn', 'Review', 'Quick Play', 'Map', 'Progress']);
    }
  });

  it('keeps Learn as the active section', () => {
    through(3);
    renderAt('/learn/roots');
    for (const nav of screen.getAllByRole('navigation', { name: 'Main' })) {
      expect(within(nav).getByRole('link', { name: /learn/i })).toHaveAttribute('aria-current', 'page');
    }
  });
});
