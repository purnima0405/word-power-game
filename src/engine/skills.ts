/**
 * Skill profile: which *kind* of knowing is weak, not just which words.
 *
 * A learner can score well overall while one component — say recall — lags.
 * Review uses this to choose what kind of practice to give, so the underlying
 * weakness gets worked on rather than only the lowest-scoring words.
 */
import { content, type Content } from '../content';
import { MIN_ANSWERS_FOR_SKILL, WEAK_SKILL_BELOW, ratio, type Tally } from '../config/mastery';
import type { SessionResult } from './scoring';
import type { Progress } from '../state/progress';

export type Skill = 'meaning' | 'practice' | 'recall' | 'challenge';

export const SKILLS: Skill[] = ['meaning', 'practice', 'recall', 'challenge'];

export const SKILL_LABELS: Record<Skill, { name: string; describes: string }> = {
  meaning: { name: 'Meaning', describes: 'recognizing what a word means' },
  practice: { name: 'Practice', describes: 'using words — matching, building, context' },
  recall: { name: 'Recall', describes: 'producing a word or its meaning from memory' },
  challenge: { name: 'Challenge', describes: 'mixed questions with no warm-up' },
};

const add = (a: Tally, b?: Tally): Tally => ({ correct: a.correct + (b?.correct ?? 0), total: a.total + (b?.total ?? 0) });
const empty = (): Tally => ({ correct: 0, total: 0 });

/** Skill tallies from one session's latest result (reviews map their categories onto skills). */
export function resultSkills(r: SessionResult): Record<Skill, Tally> {
  if (r.kind === 'review') {
    return {
      meaning: r.meaning,
      practice: add(add(add(r.practice, r.family), r.context), r.roots),
      recall: r.recall,
      challenge: r.challenge,
    };
  }
  return { meaning: r.meaning, practice: r.practice, recall: r.recall, challenge: r.challenge };
}

/** Combined profile over every completed session. */
export function skillProfile(p: Progress): Record<Skill, Tally> {
  const out = { meaning: empty(), practice: empty(), recall: empty(), challenge: empty() };
  for (const sp of Object.values(p.sessions)) {
    if (!sp.lastResult) continue;
    const s = resultSkills(sp.lastResult);
    for (const k of SKILLS) out[k] = add(out[k], s[k]);
  }
  return out;
}

/** Skills below the threshold, weakest first. */
export function weakSkills(profile: Record<Skill, Tally>): Skill[] {
  return SKILLS.filter((k) => profile[k].total >= MIN_ANSWERS_FOR_SKILL && ratio(profile[k])! < WEAK_SKILL_BELOW).sort(
    (a, b) => ratio(profile[a])! - ratio(profile[b])!,
  );
}

/** Completed lesson sessions where `skill` was weak — their words are the ones to practise it on. */
export function sessionsWeakIn(p: Progress, skill: Skill, c: Content = content) {
  return c.sessions.filter((s) => {
    const r = p.sessions[s.id]?.lastResult;
    if (!r || r.kind === 'review') return false;
    const t = resultSkills(r)[skill];
    return t.total > 0 && ratio(t)! < WEAK_SKILL_BELOW;
  });
}
