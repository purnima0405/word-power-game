import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../App';
import { content, headword } from '../content';
import { MODES, QUICK_PLAY_MODES, quickPlayRound, rootBuildQuestion, type Material } from '../engine/quickPlay';
import { createRng } from '../engine/rng';
import { isSuffix } from '../engine/roots';
import type { SessionResult } from '../engine/scoring';
import { completeSession, progressStore } from '../state/progress';

/** The words and roots of Sessions 1–n, as Quick Play sees them once those are finished. */
const material = (n: number): Material => {
  const sessions = content.sessions.filter((s) => s.number <= n);
  return { words: sessions.flatMap((s) => content.wordsOf(s)), roots: sessions.flatMap((s) => content.rootsOf(s)) };
};
const through = (n: number) => {
  for (let i = 1; i <= n; i++) completeSession(content.sessionByNumber(i)!.id, { mastery: 80 } as SessionResult);
};
const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  );

beforeEach(() => progressStore.reset());

describe('Quick Play rounds', () => {
  it('open only when a full round can be built: Duel and Mixed after Session 1, Root Rush and Build a Word after Session 3', () => {
    const open = (n: number) => QUICK_PLAY_MODES.filter((m) => quickPlayRound(m, material(n), createRng(1)).length > 0);
    expect(open(1)).toEqual(['duel', 'mixed']);
    expect(open(2)).toEqual(['duel', 'mixed']);
    expect(open(3)).toEqual(['rush', 'duel', 'build', 'mixed']);
  });

  it('are always the mode’s full length, so bests compare like with like', () => {
    for (const n of [3, 12, 30, 47]) {
      for (const mode of QUICK_PLAY_MODES) {
        expect(quickPlayRound(mode, material(n), createRng(n)), `${mode} through Session ${n}`).toHaveLength(MODES[mode].rounds);
      }
    }
  });

  it('never name a word or root beyond the finished sessions', () => {
    for (const n of [3, 8, 20]) {
      const m = material(n);
      const words = new Set(m.words.map((w) => w.id));
      const roots = new Set(m.roots.map((r) => r.value));
      const meanings = new Set([...m.roots.map((r) => r.meaning.toLowerCase()), ...m.roots.flatMap((r) => r.distractors.map((d) => d.toLowerCase()))]);
      for (const mode of QUICK_PLAY_MODES) {
        for (const q of quickPlayRound(mode, m, createRng(n + 1))) {
          q.wordIds.forEach((id) => expect(words.has(id), `${mode}: ${id}`).toBe(true));
          if (q.kind === 'choice' && q.variant === 'root') q.options.forEach((o) => expect(meanings.has(o.id.toLowerCase())).toBe(true));
          if (q.kind === 'build' && q.id.startsWith('build-roots:')) q.options.forEach((o) => expect(roots.has(o)).toBe(true));
        }
      }
    }
  });

  it('Root Rush asks root meanings, never a suffix on its own', () => {
    const round = quickPlayRound('rush', material(10), createRng(3));
    for (const q of round) {
      expect(q.kind === 'choice' && q.variant).toBe('root');
      expect(isSuffix(content.root((q as { rootId: string }).rootId))).toBe(false);
    }
  });

  it('Definition Duel asks six different words, wrong answers from the same family where it can', () => {
    const round = quickPlayRound('duel', material(3), createRng(5));
    expect(new Set(round.map((q) => headword(content.word(q.wordIds[0])))).size).toBe(6);
    // Through Session 2, every word built on ALTER has at least three relatives to draw on.
    const m = material(2);
    for (let seed = 0; seed < 20; seed++) {
      for (const q of quickPlayRound('duel', m, createRng(seed))) {
        const word = content.word(q.wordIds[0]);
        if (!word.roots.includes('alter') || q.kind !== 'choice') continue;
        q.options.forEach((o) => expect(content.word(o.id).roots.some((r) => word.roots.includes(r)), `${word.id} → ${o.id}`).toBe(true));
      }
    }
  });

  it('Build a Word uses the book’s word parts and, beyond them, the roots a word is built on', () => {
    const round = quickPlayRound('build', material(3), createRng(7));
    const kinds = round.map((q) => (q.id.startsWith('build-roots:') ? 'roots' : 'parts'));
    expect(kinds).toContain('parts');
    expect(kinds).toContain('roots');
  });
});

describe('rootBuildQuestion', () => {
  const roots = material(3).roots;
  it('shows the word’s roots in order with one blank, which is never a suffix', () => {
    const q = rootBuildQuestion(content.word('polygynous'), roots, createRng(1))!;
    expect(q.kind).toBe('build');
    if (q.kind !== 'build') return;
    expect(q.parts).toEqual(['polys', 'gyne', '-ous']);
    expect(q.parts[q.blank]).not.toBe('-ous');
    expect(q.options).toContain(q.parts[q.blank]);
    expect(new Set(q.options).size).toBe(4);
  });

  it('is null for a word with one root, or a root not reached', () => {
    expect(rootBuildQuestion(content.word('egoist'), roots.filter((r) => r.id !== 'ego'), createRng(1))).toBeNull();
    expect(rootBuildQuestion(content.word('altruism'), roots, createRng(1))).toBeNull();
  });
});

describe('the Quick Play screen', () => {
  it('lists the four modes; closed ones say how far away they are', () => {
    through(1);
    renderAt('/play');
    for (const mode of QUICK_PLAY_MODES) expect(screen.getByRole('heading', { name: MODES[mode].name })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play Definition Duel' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Play Root Rush' })).not.toBeInTheDocument();
    expect(screen.getByText(/Opens with 8 roots from finished sessions — you have 0 so far/)).toBeInTheDocument();
  });

  it('a finished round is added to the history and keeps a best, without touching the learner’s place in the book', async () => {
    through(3);
    const before = progressStore.get();
    const user = userEvent.setup();
    renderAt('/play');
    await user.click(screen.getByRole('button', { name: 'Play Definition Duel' }));
    for (let i = 0; i < MODES.duel.rounds; i++) {
      await user.click(within(screen.getByRole('list', { name: 'Answers' })).getAllByRole('button')[0]);
      await user.click(screen.getByRole('button', { name: i === MODES.duel.rounds - 1 ? /finish/i : /next/i }));
    }
    // Regression: the link points at the page already open, and must still lead back to the modes.
    await user.click(screen.getByRole('link', { name: 'Back to Quick Play' }));
    expect(screen.getByRole('heading', { name: 'Short rounds.' })).toBeInTheDocument();
    const after = progressStore.get();
    expect(after.sessions).toEqual(before.sessions);
    expect(after.runs).toEqual(before.runs);
    expect(after.history!.at(-1)).toMatchObject({ kind: 'play', title: 'Quick Play · Definition Duel' });
    expect(after.bests!.duel).toBeGreaterThanOrEqual(0);
  });

  it('Root Rush can be played without the clock, and then keeps no best', async () => {
    through(3);
    const user = userEvent.setup();
    renderAt('/play');
    await user.click(screen.getByRole('checkbox', { name: /without the clock/i }));
    await user.click(screen.getByRole('button', { name: 'Play Root Rush' }));
    expect(screen.queryByRole('button', { name: 'Pause' })).not.toBeInTheDocument();
    for (let i = 0; i < MODES.rush.rounds; i++) {
      await user.click(within(screen.getByRole('list', { name: 'Answers' })).getAllByRole('button')[0]);
      await user.click(screen.getByRole('button', { name: i === MODES.rush.rounds - 1 ? /finish/i : /next/i }));
    }
    expect(progressStore.get().history!.at(-1)).toMatchObject({ title: 'Quick Play · Root Rush', detail: expect.stringContaining('untimed') });
    expect(progressStore.get().bests?.rush).toBeUndefined();
  });
});
