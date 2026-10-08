import { MASTERY_WEIGHTS, computeMastery, masteryLevel } from '../config/mastery';
import { reviewPlan, reviewQuestions } from '../screens/Review';
import { skillProfile, weakSkills } from '../engine/skills';
import { completeSession, progressStore } from '../state/progress';
import type { SessionResult } from '../engine/scoring';

const t = (correct: number, total = 20) => ({ correct, total });

describe('mastery config', () => {
  it('keeps the chosen weights and they sum to 1', () => {
    expect(MASTERY_WEIGHTS).toEqual({ meaning: 0.2, practice: 0.15, recall: 0.25, challenge: 0.4 });
    expect(Object.values(MASTERY_WEIGHTS).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  });

  it('computes the weighted score', () => {
    // 0.2·1 + 0.15·0.5 + 0.25·0.5 + 0.4·1 = 0.8
    expect(computeMastery({ meaning: t(20), practice: t(10), recall: t(10), challenge: t(20) })).toBe(80);
  });

  it('re-weights when a component has no questions', () => {
    expect(computeMastery({ meaning: t(20), challenge: t(0) })).toBe(Math.round((0.2 / 0.6) * 100));
  });

  it('labels levels in plain language', () => {
    expect(masteryLevel(84).label).toBe('Strong');
    expect(masteryLevel(70).label).toBe('Learning');
    expect(masteryLevel(62).label).toBe('Needs review');
  });
});

describe('skill-based review', () => {
  const lesson = (over: Partial<SessionResult>): SessionResult => ({
    kind: 'lesson', wordsLearned: 10, totalWords: 10, rootsUnderstood: 0, totalRoots: 0,
    meaning: t(19), practice: t(18), recall: t(9), challenge: t(16), mastery: 70, weakWordIds: [], ...over,
  });

  beforeEach(() => progressStore.reset());

  it('spots weak recall even when the overall score looks fine', () => {
    // Meaning 95%, practice 90%, recall 45%, challenge 80%.
    completeSession('s01', lesson({}));
    const profile = skillProfile(progressStore.get());
    expect(weakSkills(profile)).toEqual(['recall']);
  });

  it('review focuses on recall and practises it on that session\'s words', () => {
    completeSession('s01', lesson({}));
    const plan = reviewPlan(progressStore.get());
    expect(plan.focus).toBe('recall');
    expect(plan.weak).toEqual([]);
    expect(plan.wordIds.length).toBeGreaterThan(0);
    const kinds = new Set(reviewQuestions(plan.wordIds, plan.focus).map((q) => q.kind));
    expect(kinds).toEqual(new Set(['type-meaning', 'type-word']));
  });

  it('with no weak skill, review is just the missed words', () => {
    completeSession('s01', lesson({ recall: t(19) }));
    expect(reviewPlan(progressStore.get()).focus).toBeNull();
  });
});
