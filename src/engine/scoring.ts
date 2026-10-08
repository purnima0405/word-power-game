import type { ScoreCategory, SessionPlan } from './steps';

/** One recorded answer, keyed by step key. `correct` is first-try correctness. */
export interface AnswerRecord {
  correct: boolean;
  /** Words the learner missed in this answer (a match board can miss some pairs). */
  missedWordIds: string[];
}

export interface SessionResult {
  wordsLearned: number;
  totalWords: number;
  rootsUnderstood: number;
  totalRoots: number;
  meaning: Tally;
  practice: Tally;
  recall: Tally;
  challenge: Tally;
  mastery: number;
  weakWordIds: string[];
}

export interface Tally {
  correct: number;
  total: number;
}

const WEIGHTS: Record<Exclude<ScoreCategory, 'root'>, number> = {
  meaning: 0.2,
  practice: 0.15,
  recall: 0.25,
  challenge: 0.4,
};

export function scoreSession(plan: SessionPlan, answers: Record<string, AnswerRecord>): SessionResult {
  const tallies: Record<ScoreCategory, Tally> = {
    meaning: { correct: 0, total: 0 },
    root: { correct: 0, total: 0 },
    practice: { correct: 0, total: 0 },
    recall: { correct: 0, total: 0 },
    challenge: { correct: 0, total: 0 },
  };
  const weak = new Set<string>();

  for (const step of plan.steps) {
    if (step.type !== 'question') continue;
    const a = answers[step.key];
    const t = tallies[step.category];
    t.total++;
    if (a?.correct) t.correct++;
    a?.missedWordIds.forEach((id) => weak.add(id));
  }

  const ratio = (t: Tally) => (t.total ? t.correct / t.total : 1);
  let weighted = 0;
  let weightSum = 0;
  for (const [cat, w] of Object.entries(WEIGHTS) as [keyof typeof WEIGHTS, number][]) {
    if (!tallies[cat].total) continue;
    weighted += ratio(tallies[cat]) * w;
    weightSum += w;
  }

  const discovered = new Set(plan.discoveryOrder);
  return {
    wordsLearned: plan.session.wordIds.filter((id) => discovered.has(id)).length,
    totalWords: plan.session.wordIds.length,
    rootsUnderstood: tallies.root.correct,
    totalRoots: tallies.root.total,
    meaning: tallies.meaning,
    practice: tallies.practice,
    recall: tallies.recall,
    challenge: tallies.challenge,
    mastery: Math.round((weightSum ? weighted / weightSum : 1) * 100),
    // Keep the book's order for the review list.
    weakWordIds: plan.session.wordIds.filter((id) => weak.has(id)),
  };
}
