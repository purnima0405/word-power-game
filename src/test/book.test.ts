import { content } from '../content';
import { planSession } from '../engine/steps';

const stepWords = (plan: ReturnType<typeof planSession>) =>
  plan.steps.flatMap((s) =>
    s.type === 'question' ? s.question.wordIds : s.type === 'pronounce' ? s.wordIds : 'wordId' in s && s.wordId ? [s.wordId] : [],
  );

describe('the whole book', () => {
  it('has every session imported, in order', () => {
    expect(content.sessions.map((s) => s.number)).toEqual(content.book.outline.map((o) => o.number));
    expect(content.totalSessions).toBe(47);
  });

  it('marks exactly Sessions 18, 38 and 47 as comprehensive reviews, with no new words', () => {
    const reviews = content.sessions.filter((s) => s.kind === 'review');
    expect(reviews.map((s) => s.number)).toEqual([18, 38, 47]);
    for (const r of reviews) expect(r.wordIds).toEqual([]);
  });

  it.each(content.sessions.map((s) => [s.number]))('Session %i plans without using later words', (n) => {
    const session = content.sessionByNumber(n)!;
    const plan = planSession(session, 7);
    expect(plan.steps.length).toBeGreaterThan(1);
    for (const id of stepWords(plan)) {
      expect(content.sessionOfWord(id).number).toBeLessThanOrEqual(n);
    }
    if (session.kind === 'review') {
      const [from, to] = session.covers!;
      const generated = plan.steps.filter((s) => s.type === 'question' && !s.source);
      expect(generated.length).toBeGreaterThan(20);
      for (const s of generated) {
        for (const id of (s as { question: { wordIds: string[] } }).question.wordIds) {
          const k = content.sessionOfWord(id).number;
          expect(k >= from && k <= to).toBe(true);
        }
      }
    } else if (session.wordIds.length) {
      // Every word the session teaches is discovered in it.
      expect(new Set(plan.discoveryOrder)).toEqual(new Set(session.wordIds));
    }
  });

  it('every yes/no label is display text (YAML must not turn True/False into booleans)', () => {
    for (const s of content.sessions) {
      for (const id of s.exerciseIds) {
        const ex = content.exercise(id);
        if (ex.type === 'yesno' && ex.labels) for (const l of ex.labels) expect(typeof l).toBe('string');
      }
    }
  });

  it('review sessions include every generated question type', () => {
    const plan = planSession(content.sessionByNumber(18)!, 3);
    const variants = new Set(
      plan.steps.flatMap((s) => (s.type === 'question' && !s.source ? [s.question.kind === 'choice' ? s.question.variant : s.question.kind] : [])),
    );
    for (const v of ['meaning', 'root', 'family', 'odd-one-out', 'complete-family', 'build', 'type-meaning']) {
      expect(variants.has(v as never), v).toBe(true);
    }
  });
});
