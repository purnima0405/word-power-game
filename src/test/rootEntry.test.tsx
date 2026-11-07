import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../App';
import { content } from '../content';
import { combinesWith } from '../engine/roots';
import type { SessionResult } from '../engine/scoring';
import { availableRoots, completeSession, progressStore, recordWordResult } from '../state/progress';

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
const available = (id: string) => availableRoots(progressStore.get()).find((r) => r.root.id === id)!;
/** The family as the tree draws it: one expandable button per word. */
const treeWords = () => screen.queryAllByRole('button', { expanded: false }).map((b) => b.querySelector('.font-serif')!.textContent);
/** A root's own button on the Map's chart: its spelling, then its meaning. */
const rootButtons = (id: string) => screen.getAllByRole('button').filter((b) => b.textContent === content.root(id).value + content.root(id).meaning);
const combinesSection = () => screen.getByText('Combines with').nextElementSibling as HTMLElement;

beforeEach(() => progressStore.reset());

describe('a root’s entry', () => {
  it('sets out what the book says: spelling, meaning, origin, note and where it is taught', () => {
    through(3);
    renderAt('/learn/roots/dexter');
    const root = content.root('dexter');
    expect(screen.getByRole('heading', { level: 1, name: 'dexter' })).toBeInTheDocument();
    expect(screen.getByText('Latin root · taught in Session 3')).toBeInTheDocument();
    expect(screen.getAllByText(root.meaning).length).toBeGreaterThan(0);
    if (root.note) expect(screen.getByText(root.note)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /the roots/i })).toHaveAttribute('href', '/learn/roots');
    // The page's title is the root: the family tree below it doesn't repeat it.
    expect(screen.getAllByText('dexter', { selector: 'h1, p' })).toHaveLength(1);
  });

  it('draws the family so far as a tree, only with words reached', () => {
    through(3);
    renderAt('/learn/roots/verto');
    // verto's family reaches into Sessions 32 and 36; only Session 1's words are met.
    expect(treeWords()).toEqual(['introvert', 'extrovert', 'ambivert']);
    const ahead = content.root('verto').wordIds.length - 3;
    expect(screen.getByText(`+ ${ahead} more in the sessions ahead`)).toBeInTheDocument();
    expect(screen.queryByText(/versatil/)).not.toBeInTheDocument();
  });

  it('opens a word in the tree with roots in its brackets only when reached', async () => {
    through(3);
    const user = userEvent.setup();
    renderAt('/learn/roots/dexter');
    const reached = new Set(availableRoots(progressStore.get()).map((r) => r.root.value));
    for (const id of available('dexter').family.map((w) => w.id)) {
      const word = content.word(id);
      await user.click(screen.getAllByRole('button', { expanded: false }).find((b) => b.textContent!.startsWith(word.word))!);
      const brackets = [...document.querySelectorAll('p')].find((p) => p.textContent!.startsWith('['));
      for (const b of brackets ? [...brackets.querySelectorAll('b')] : []) expect(reached).toContain(b.textContent);
    }
  });

  it('names the reached roots it combines with, through words met, each linking to its own entry', () => {
    through(3);
    renderAt('/learn/roots/ego');
    const expected = combinesWith('ego', available('ego').family, availableRoots(progressStore.get()));
    expect(expected.length).toBeGreaterThan(0);
    const items = within(combinesSection()).getAllByRole('listitem');
    expect(items.map((li) => within(li).getByRole('link').getAttribute('href'))).toEqual(expected.map((c) => `/learn/roots/${c.other.id}`));
    items.forEach((li, i) => expect(li).toHaveTextContent(`in ${expected[i].shared.map((w) => w.word).join(', ')}`));
  });

  it('“Combines with” agrees with the Word Map’s entry for the same root', async () => {
    through(3);
    const user = userEvent.setup();
    window.matchMedia = ((q: string) => ({ matches: q.includes('min-width'), addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
    try {
      const { unmount } = renderAt('/learn/roots/ego');
      const here = within(combinesSection())
        .getAllByRole('link')
        .map((a) => a.textContent);
      unmount();
      renderAt('/map');
      await user.click(rootButtons('ego')[0]);
      const onMap = within(screen.getAllByText('Combines with')[0].nextElementSibling as HTMLElement)
        .getAllByRole('button')
        .map((b) => b.textContent);
      expect(here).toEqual(onMap);
    } finally {
      Reflect.deleteProperty(window, 'matchMedia');
    }
  });

  it('a root with no words in the book, once reached, says so and offers no study', () => {
    through(10);
    renderAt('/learn/roots/pedis');
    expect(screen.getByText('The book lists no words built on this root.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Study this family' })).toBeDisabled();
    expect(screen.queryByRole('link', { name: /word map/i })).not.toBeInTheDocument();
    expect(screen.getByText('Stands alone, so far.')).toBeInTheDocument();
  });

  it('a root whose words all come later says they are ahead, without naming them', () => {
    through(10);
    renderAt('/learn/roots/tele-prefix');
    expect(screen.getByText('Its words come in the sessions ahead.')).toBeInTheDocument();
    for (const id of content.root('tele-prefix').wordIds) expect(screen.queryByText(content.word(id).word)).not.toBeInTheDocument();
  });

  it('keeps roots that share a spelling apart by id', () => {
    through(15);
    renderAt('/learn/roots/in-negative');
    expect(screen.getByText('Latin root · taught in Session 15')).toBeInTheDocument();
    // The meaning beneath the headword is this in-'s, not Session 13's ("in").
    const meaning = screen.getByRole('heading', { level: 1, name: 'in-' }).nextElementSibling!;
    expect(meaning).toHaveTextContent(new RegExp(`^${content.root('in-negative').meaning}`));
    expect(meaning).not.toHaveTextContent(/^in\b/);
  });

  it('never opens a root not yet reached, nor an unknown one, and names neither', () => {
    through(3);
    for (const id of ['tele-prefix', 'no-such-root']) {
      const { unmount } = renderAt(`/learn/roots/${id}`);
      expect(screen.getByRole('heading', { name: 'The roots' })).toBeInTheDocument();
      expect(screen.queryByText('tele-')).not.toBeInTheDocument();
      unmount();
    }
  });

  it('a session in progress opens its roots once one of its words is met', () => {
    through(1);
    const { unmount } = renderAt('/learn/roots/ego');
    expect(screen.queryByRole('heading', { level: 1, name: 'ego' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Your first roots will appear here.' })).toBeInTheDocument();
    unmount();
    recordWordResult(['ego'], true);
    renderAt('/learn/roots/ego');
    expect(screen.getByRole('heading', { level: 1, name: 'ego' })).toBeInTheDocument();
  });

  it('shows the learner’s record for the family, from saved word progress', () => {
    through(3);
    recordWordResult(['egoist'], false);
    renderAt('/learn/roots/ego');
    const family = available('ego').family.length;
    expect(screen.getByText(`${family} words met · 1 marked for review`)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /review marked words/i })).toHaveAttribute('href', '/review');
  });

  it('leads on to study and to the Word Map', () => {
    through(3);
    renderAt('/learn/roots/dexter');
    expect(screen.getByRole('link', { name: /study this family/i })).toHaveAttribute('href', '/learn/roots/dexter/study');
    expect(screen.getByRole('link', { name: 'See it on the Word Map' })).toHaveAttribute('href', '/map?root=dexter');
  });
});

describe('the Word Map and the roots link to each other', () => {
  beforeEach(() => {
    window.matchMedia = ((q: string) => ({ matches: q.includes('min-width'), addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  });
  afterEach(() => Reflect.deleteProperty(window, 'matchMedia'));

  it('/map?root= opens the Map on that root’s entry', () => {
    through(3);
    renderAt('/map?root=dexter');
    expect(screen.getAllByText('Root · Latin · Session 3').length).toBeGreaterThan(0);
    expect(rootButtons('dexter').length).toBeGreaterThan(0);
    for (const b of rootButtons('dexter')) expect(b).toHaveAttribute('aria-pressed', 'true');
  });

  it('ignores a root that is not on the map, naming nothing', () => {
    through(3);
    renderAt('/map?root=tele-prefix');
    expect(screen.queryByText(/^Root ·/)).not.toBeInTheDocument();
    expect(screen.queryByText('tele-')).not.toBeInTheDocument();
    expect(screen.getByText('How to read the chart')).toBeInTheDocument();
  });

  it('a root’s entry on the Map links to its page in The roots', async () => {
    through(3);
    const user = userEvent.setup();
    renderAt('/map');
    await user.click(rootButtons('dexter')[0]);
    for (const a of screen.getAllByRole('link', { name: /open in the roots/i })) expect(a).toHaveAttribute('href', '/learn/roots/dexter');
  });
});
