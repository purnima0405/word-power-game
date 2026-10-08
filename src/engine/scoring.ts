import { computeMastery, type Tally } from '../config/mastery';
import type { ScoreCategory, SessionPlan } from './steps';

export type { Tally };

/** One recorded answer, keyed by step key. `correct` is first-try correctness. */
export interface AnswerRecord {
  correct: boolean;
  /** Words the learner missed in this answer (a match board can miss some pairs). */
  missedWordIds: string[];
}

export interface SessionResult {
  /** Absent on results saved before reviews existed — treat as 'lesson'. */
  kind?: 'lesson' | 'review';
  wordsLearned: number;
  totalWords: number;
  rootsUnderstood: number;
  totalRoots: number;
  meaning: Tally;
  practice: Tally;
  recall: Tally;
  challenge: Tally;
  roots?: Tally;
  family?: Tally;
  context?: Tally;
  /** Reviews: the book's own test questions only, for the book's scoring scale. */
  book?: Tally;
  /** Lessons: weighted mastery. Reviews: overall retention (share answered correctly). */
  mastery: number;
  weakWordIds: string[];
}

export function scoreSession(plan: SessionPlan, answers: Record<string, AnswerRecord>): SessionResult {
  const tallies = Object.fromEntries(
    (['meaning', 'root', 'family', 'context', 'practice', 'recall', 'challenge'] as ScoreCategory[]).map((c) => [
      c,
      { correct: 0, total: 0 },
    ]),
  ) as Record<ScoreCategory, Tally>;
  const weak = new Set<string>();
  const book: Tally = { correct: 0, total: 0 };

  for (const step of plan.steps) {
    if (step.type !== 'question') continue;
    const a = answers[step.key];
    const t = tallies[step.category];
    t.total++;
    if (a?.correct) t.correct++;
    if (step.source) {
      book.total++;
      if (a?.correct) book.correct++;
    }
    a?.missedWordIds.forEach((id) => weak.add(id));
  }

  const isReview = plan.session.kind === 'review';
  const all = Object.values(tallies).reduce((acc, t) => ({ correct: acc.correct + t.correct, total: acc.total + t.total }), {
    correct: 0,
    total: 0,
  });
  const discovered = new Set(plan.discoveryOrder);
  const wordOrder = isReview ? plan.reviewWordIds : plan.session.wordIds;

  return {
    kind: isReview ? 'review' : 'lesson',
    wordsLearned: plan.session.wordIds.filter((id) => discovered.has(id)).length,
    totalWords: plan.session.wordIds.length,
    rootsUnderstood: tallies.root.correct,
    totalRoots: tallies.root.total,
    meaning: tallies.meaning,
    practice: tallies.practice,
    recall: tallies.recall,
    challenge: tallies.challenge,
    roots: tallies.root,
    family: tallies.family,
    context: tallies.context,
    book: isReview ? book : undefined,
    mastery: isReview
      ? Math.round((all.total ? all.correct / all.total : 1) * 100)
      : computeMastery({ meaning: tallies.meaning, practice: tallies.practice, recall: tallies.recall, challenge: tallies.challenge }),
    // Keep the book's order for the review list.
    weakWordIds: wordOrder.filter((id) => weak.has(id)),
  };
}
