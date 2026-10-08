/**
 * Mastery — the single place where scoring rules live.
 * Change the numbers here; nothing else in the app hard-codes them.
 */

/**
 * How much each part of a session counts toward its mastery score.
 * The challenge weighs most: mastery should mean "I can show I know this
 * on my own", not "I recognized the right answer".
 */
export const MASTERY_WEIGHTS = {
  meaning: 0.2,
  practice: 0.15,
  recall: 0.25,
  challenge: 0.4,
} as const;

export type MasteryComponent = keyof typeof MASTERY_WEIGHTS;

/** Plain-language levels, checked top to bottom. */
export const MASTERY_LEVELS = [
  { id: 'mastered', min: 80, label: 'Strong' },
  { id: 'learning', min: 65, label: 'Learning' },
  { id: 'review', min: 0, label: 'Needs review' },
] as const;

export type MasteryLevel = (typeof MASTERY_LEVELS)[number];

/** A skill (meaning, recall, …) counts as weak below this ratio… */
export const WEAK_SKILL_BELOW = 0.65;
/** …once it has at least this many answers behind it. */
export const MIN_ANSWERS_FOR_SKILL = 4;

export interface Tally {
  correct: number;
  total: number;
}

export const ratio = (t: Tally | undefined) => (t && t.total ? t.correct / t.total : null);

/** Weighted mastery, 0–100. Components with no questions are left out and the rest re-weighted. */
export function computeMastery(tallies: Partial<Record<MasteryComponent, Tally>>): number {
  let weighted = 0;
  let weightSum = 0;
  for (const [component, weight] of Object.entries(MASTERY_WEIGHTS) as [MasteryComponent, number][]) {
    const r = ratio(tallies[component]);
    if (r === null) continue;
    weighted += r * weight;
    weightSum += weight;
  }
  return Math.round((weightSum ? weighted / weightSum : 1) * 100);
}

export function masteryLevel(percent: number): MasteryLevel {
  return MASTERY_LEVELS.find((l) => percent >= l.min) ?? MASTERY_LEVELS[MASTERY_LEVELS.length - 1];
}
