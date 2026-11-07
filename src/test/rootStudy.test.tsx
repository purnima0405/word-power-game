import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../App';
import { content, headword } from '../content';
import { MASTERY_LEVELS } from '../config/mastery';
import { createRng } from '../engine/rng';
import { STUDY_WORDS, rootStudyQuestions } from '../engine/roots';
import type { SessionResult } from '../engine/scoring';
import { availableRoots, completeSession, markSeen, progressStore, startRun, unlockedWordIds, weakWordIds } from '../state/progress';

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
/** The study as the screen builds it, for the learner's current progress. */
const study = (rootId: string, seed: number) => {
  const p = progressStore.get();
  return rootStudyQuestions(
    rootId,
    availableRoots(p),
    unlockedWordIds(p).map((id) => content.word(id)),
    createRng(seed),
  );
};
/** Answer every question: the first option of a choice, "I don't remember" for recall. */
async function finishStudy(user: ReturnType<typeof userEvent.setup>) {
  for (let guard = 0; guard < 20; guard++) {
    if (screen.queryByRole('button', { name: /study again/i })) return;
    const skip = screen.queryByRole('button', { name: 'I don’t remember' }) ?? screen.queryByRole('button', { name: "I don't remember" });
    if (skip) await user.click(skip);
    else await user.keyboard('1');
    await user.click(screen.getByRole('button', { name: /^(Next|Finish)/ }));
  }
  throw new Error('The study did not finish.');
}

beforeEach(() => progressStore.reset());

describe('root study questions', () => {
  it.each([3, 15, 47])('use only reached words and roots, for every reached root (Sessions 1–%i complete)', (n) => {
    through(n);
    const p = progressStore.get();
    const roots = availableRoots(p);
    const unlocked = new Set(unlockedWordIds(p));
    const reachedMeanings = new Set(roots.map((r) => r.root.meaning));
    for (const { root, family } of roots.filter((r) => r.family.length)) {
      for (const seed of [1, 2]) {
        const qs = study(root.id, seed);
        expect(new Set(qs.map((q) => q.id)).size).toBe(qs.length);
        expect(qs.length).toBeLessThanOrEqual(1 + 2 + STUDY_WORDS + 1);
        // Opens on what the root means, closes on recall of one of its words.
        const first = qs[0];
        expect(first.kind === 'choice' && first.variant === 'root' && first.rootId === root.id).toBe(true);
        const last = qs[qs.length - 1];
        expect(last.kind === 'type-meaning' && family.some((w) => w.id === last.wordId)).toBe(true);
        for (const q of qs) {
          for (const id of q.wordIds) expect(unlocked).toContain(id);
          if (q.kind !== 'choice') continue;
          if (q.variant === 'root') {
            for (const o of q.options) if (o.id !== root.meaning) expect(reachedMeanings.has(o.id) || root.distractors.includes(o.id)).toBe(true);
          } else {
            for (const o of q.options) expect(unlocked).toContain(o.id);
          }
        }
      }
    }
  }, 20_000); // every reached root of the whole book; slow when the suite runs in parallel

  it('asks about each word once, even one the book lists twice', () => {
    through(47);
    const roots = availableRoots(progressStore.get()).filter((r) => new Set(r.family.map(headword)).size < r.family.length);
    expect(roots.length).toBeGreaterThan(0);
    for (const { root } of roots) {
      const perWord = study(root.id, 3).filter((q) => q.id.startsWith('study-meaning:') || q.id.startsWith('study-reverse:'));
      const heads = perWord.map((q) => headword(content.word(q.wordIds[0])));
      expect(new Set(heads).size).toBe(heads.length);
    }
  });

  it('none for a root not reached, unknown, or without a word met', () => {
    through(10);
    expect(study('tele-prefix', 1)).toEqual([]); // reached, words all ahead
    expect(study('pedis', 1)).toEqual([]); // reached, no words in the book
    expect(study('manus', 1)).toEqual([]); // not reached (Session 22)
    expect(study('no-such-root', 1)).toEqual([]);
  });

  it('a session in progress: only the words met so far', () => {
    through(1);
    startRun('s02', 1);
    markSeen(['ego']);
    for (const seed of [1, 2, 3, 4, 5]) {
      const qs = study('ego', seed);
      // The family studied: Session 1's egoist and egotist, and the one Session 2 word met.
      const recalled = qs[qs.length - 1];
      expect(['egoist', 'egotist', 'ego']).toContain(recalled.kind === 'type-meaning' && recalled.wordId);
      // Outsiders (odd one out, distractors) come from Session 1; nothing else of Session 2.
      for (const id of qs.flatMap((q) => q.wordIds)) {
        expect(id === 'ego' || content.sessionOfWord(id).number === 1).toBe(true);
      }
    }
  });
});

describe('studying a root on screen', () => {
  it('runs in the shared drill, ends on a level, and leaves the learner’s place in the book alone', async () => {
    through(3);
    startRun('s04', 7); // Session 4 under way
    const before = progressStore.get();
    const user = userEvent.setup();
    renderAt('/learn/roots/dexter/study');
    expect(screen.getByText(/The dexter family · only words you have reached/)).toBeInTheDocument();
    await finishStudy(user);

    const after = progressStore.get();
    // Session results, the run under way and what is unlocked are untouched.
    expect(after.sessions).toEqual(before.sessions);
    expect(after.runs).toEqual(before.runs);
    expect(unlockedWordIds(after)).toEqual(unlockedWordIds(before));
    // Word progress is recorded as in Quick Play; the skipped recall is marked for review.
    const answered = Object.values(after.words).reduce((n, w) => n + w.correct + w.wrong, 0);
    expect(answered).toBeGreaterThan(0);
    expect(weakWordIds(after).length).toBeGreaterThan(0);
    for (const id of Object.keys(after.words)) expect(unlockedWordIds(after)).toContain(id);

    // A level from the existing thresholds, and the way back to the root.
    const labels = MASTERY_LEVELS.map((l) => l.label);
    expect(labels.some((l) => screen.queryByText(l))).toBe(true);
    expect(screen.getByText(/in this study\. Your place in the book is unchanged\./)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to dexter' })).toHaveAttribute('href', '/learn/roots/dexter');
  });

  it('can be studied again, from the first question', async () => {
    through(3);
    const user = userEvent.setup();
    renderAt('/learn/roots/dexter/study');
    await finishStudy(user);
    await user.click(screen.getByRole('button', { name: /study again/i }));
    expect(screen.getByText(/^1 \/ \d+$/)).toBeInTheDocument();
    expect(screen.getByText('What does this root mean?')).toBeInTheDocument();
  });

  it('a root with nothing to study goes back to its entry; one not reached, to the index', () => {
    through(10);
    const { unmount } = renderAt('/learn/roots/pedis/study');
    expect(screen.getByRole('heading', { level: 1, name: 'pedis' })).toBeInTheDocument();
    unmount();
    renderAt('/learn/roots/manus/study');
    expect(screen.getByRole('heading', { name: 'The roots' })).toBeInTheDocument();
    expect(screen.queryByText('manus')).not.toBeInTheDocument();
  });
});
