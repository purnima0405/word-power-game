import { content } from '../content';
import { buildChallenge } from '../engine/questions';
import { createRng } from '../engine/rng';
import { scoreSession } from '../engine/scoring';
import { planSession } from '../engine/steps';

const s1 = content.sessionByNumber(1)!;
const s2 = content.sessionByNumber(2)!;

const wordsIn = (plan: ReturnType<typeof planSession>) =>
  new Set(plan.steps.flatMap((s) => ('wordId' in s && s.wordId ? [s.wordId] : s.type === 'question' ? s.question.wordIds : s.type === 'pronounce' ? s.wordIds : [])));

describe('session plan', () => {
  it('discovers words in the book order', () => {
    expect(planSession(s1, 1).discoveryOrder).toEqual(s1.wordIds);
    expect(planSession(s2, 1).discoveryOrder).toEqual(s2.wordIds);
  });

  it.each([1, 2, 3, 99])('only uses words from the session itself (seed %i)', (seed) => {
    for (const s of [s1, s2]) {
      for (const id of wordsIn(planSession(s, seed))) expect(content.word(id).sessionId).toBe(s.id);
    }
  });

  it('is deterministic for a seed (so a session can resume)', () => {
    const keys = (seed: number) => planSession(s2, seed).steps.map((s) => s.key);
    expect(keys(7)).toEqual(keys(7));
  });

  it('follows the session arc: intro → discover → practice → recall → 10-question challenge', () => {
    const plan = planSession(s1, 3);
    expect(plan.steps[0].type).toBe('intro');
    const phases = plan.steps.map((s) => s.phase);
    const first = (p: string) => phases.indexOf(p as never);
    expect(first('Discover')).toBeLessThan(first('Practice'));
    expect(first('Practice')).toBeLessThan(first('Recall'));
    expect(first('Recall')).toBeLessThan(first('Challenge'));
    expect(plan.steps.filter((s) => s.type === 'question' && s.phase === 'Challenge')).toHaveLength(10);
  });

  it('includes every exercise from the book, in order', () => {
    const plan = planSession(s2, 1);
    const sources = plan.steps.filter((s) => s.type === 'question' && s.source).map((s) => (s as { key: string }).key.split(':')[0]);
    expect([...new Set(sources)]).toEqual(s2.exerciseIds);
  });

  it('asks about roots only in sessions that teach them', () => {
    expect(planSession(s1, 1).steps.some((s) => s.phase === 'Roots')).toBe(false);
    expect(planSession(s2, 1).steps.filter((s) => s.type === 'family')).toHaveLength(2);
  });

  it('typed recall covers every word', () => {
    const plan = planSession(s2, 1);
    const typed = plan.steps.filter((s) => s.type === 'question' && s.question.kind === 'type-meaning' && s.phase === 'Recall');
    expect(typed).toHaveLength(s2.wordIds.length);
  });
});

describe('challenge', () => {
  it('never draws from outside its pool', () => {
    const pool = content.wordsOf(s1);
    for (let seed = 0; seed < 25; seed++) {
      const qs = buildChallenge(pool, createRng(seed), 10);
      expect(qs).toHaveLength(10);
      for (const q of qs) for (const id of q.wordIds) expect(content.word(id).sessionId).toBe('s01');
      // Distractors too: word options must all come from Session 1.
      for (const q of qs) {
        if (q.kind === 'choice' && (q.variant === 'meaning' || q.variant === 'reverse' || q.variant === 'context')) {
          for (const o of q.options) expect(content.word(o.id).sessionId).toBe('s01');
        }
      }
    }
  });

  it('mixes question types', () => {
    const kinds = new Set(buildChallenge(content.wordsOf(s2), createRng(5), 10).map((q) => (q.kind === 'choice' ? q.variant : q.kind)));
    expect(kinds.size).toBeGreaterThanOrEqual(6);
  });
});

describe('scoring', () => {
  it('scores a perfect run at 100% with nothing to review', () => {
    const plan = planSession(s1, 1);
    const answers = Object.fromEntries(plan.steps.filter((s) => s.type === 'question').map((s) => [s.key, { correct: true, missedWordIds: [] }]));
    const r = scoreSession(plan, answers);
    expect(r.mastery).toBe(100);
    expect(r.wordsLearned).toBe(10);
    expect(r.weakWordIds).toEqual([]);
  });

  it('lists missed words for review in book order', () => {
    const plan = planSession(s1, 1);
    const answers = Object.fromEntries(
      plan.steps.filter((s) => s.type === 'question').map((s) => [s.key, { correct: false, missedWordIds: s.type === 'question' ? s.question.wordIds : [] }]),
    );
    const r = scoreSession(plan, answers);
    expect(r.weakWordIds).toEqual(s1.wordIds);
    expect(r.mastery).toBe(0);
  });
});
