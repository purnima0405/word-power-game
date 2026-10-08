/**
 * Turns one session into an ordered list of playable steps.
 *
 * The order of discovery and of the book's exercises comes straight from the
 * session's `sections` (i.e. the book). The app adds its own games — word
 * builder, context, typed recall — in the practice block, and a final
 * challenge, all built only from this session's words.
 */
import { content, type Content, type Session } from '../content';
import {
  buildChallenge,
  buildQuestion,
  contextQuestion,
  exerciseQuestions,
  meaningQuestion,
  rootQuestion,
  type Question,
} from './questions';
import { createRng, shuffle } from './rng';

export type Phase = 'Discover' | 'Roots' | 'Practice' | 'Recall' | 'Challenge';

/** How a step's answer counts toward the session score. */
export type ScoreCategory = 'meaning' | 'root' | 'practice' | 'recall' | 'challenge';

export type Step =
  | { key: string; type: 'intro'; phase: Phase }
  | { key: string; type: 'idea'; phase: Phase; wordId: string }
  | { key: string; type: 'word'; phase: Phase; wordId: string; rootId?: string }
  | { key: string; type: 'family'; phase: Phase; rootId: string }
  | { key: string; type: 'pronounce'; phase: Phase; wordIds: string[] }
  | { key: string; type: 'banner'; phase: Phase; title: string; body: string }
  | { key: string; type: 'question'; phase: Phase; category: ScoreCategory; question: Question; source?: string; wordId?: string };

export interface SessionPlan {
  session: Session;
  steps: Step[];
  /** Ordered word ids as discovered — drives "Word 4 of 12". */
  discoveryOrder: string[];
}

const MAX_CONTEXT = 5;

export function planSession(session: Session, seed: number, c: Content = content): SessionPlan {
  const rng = createRng(`${session.id}:${seed}`);
  const pool = c.wordsOf(session);
  const knownRoots = c.sessions.filter((s) => s.number <= session.number).flatMap((s) => c.rootsOf(s));
  const steps: Step[] = [{ key: 'intro', type: 'intro', phase: 'Discover' }];
  const discoveryOrder: string[] = [];
  let practiceInserted = false;

  const q = (phase: Phase, category: ScoreCategory, question: Question, extra: Partial<Step> = {}) =>
    steps.push({ key: question.id, type: 'question', phase, category, question, ...extra } as Step);

  const insertPractice = () => {
    if (practiceInserted) return;
    practiceInserted = true;
    const builds = pool.map((w) => buildQuestion(w, pool, rng, c)).filter((x): x is Question => !!x);
    const contexts = shuffle(pool, rng)
      .map((w) => contextQuestion(w, pool, rng))
      .filter((x): x is Question => !!x)
      .slice(0, MAX_CONTEXT);
    if (builds.length) {
      steps.push({ key: 'banner:build', type: 'banner', phase: 'Practice', title: 'Word builder', body: 'Put the pieces back together.' });
      builds.forEach((b) => q('Practice', 'practice', b, { wordId: b.wordIds[0] }));
    }
    if (contexts.length) {
      steps.push({ key: 'banner:context', type: 'banner', phase: 'Practice', title: 'In context', body: 'Sentences from the book, with a word missing.' });
      contexts.forEach((x) => q('Practice', 'practice', x, { wordId: x.wordIds[0] }));
    }
    steps.push({
      key: 'banner:recall',
      type: 'banner',
      phase: 'Recall',
      title: 'Your turn',
      body: 'Explain each word in your own words. No options this time.',
    });
    shuffle(pool, rng).forEach((w) =>
      q('Recall', 'recall', { id: `type:${w.id}`, kind: 'type-meaning', wordIds: [w.id], wordId: w.id }, { wordId: w.id }),
    );
  };

  for (const section of session.sections) {
    if (section.kind === 'ideas') {
      for (const id of section.wordIds) {
        discoveryOrder.push(id);
        steps.push({ key: `idea:${id}`, type: 'idea', phase: 'Discover', wordId: id });
        steps.push({ key: `word:${id}`, type: 'word', phase: 'Discover', wordId: id });
        q('Discover', 'meaning', meaningQuestion(c.word(id), pool, rng), { wordId: id });
      }
    } else if (section.kind === 'root') {
      const root = c.root(section.rootId);
      q('Roots', 'root', rootQuestion(root, knownRoots, rng));
      steps.push({ key: `family:${root.id}`, type: 'family', phase: 'Roots', rootId: root.id });
      for (const id of section.wordIds) {
        discoveryOrder.push(id);
        steps.push({ key: `word:${id}`, type: 'word', phase: 'Discover', wordId: id, rootId: root.id });
        q('Discover', 'meaning', meaningQuestion(c.word(id), pool, rng), { wordId: id });
      }
    } else if (section.kind === 'pronounce') {
      steps.push({ key: `pronounce:${steps.length}`, type: 'pronounce', phase: 'Practice', wordIds: section.wordIds });
    } else {
      const ex = c.exercise(section.exerciseId);
      // The book's recall test comes after the app's practice games.
      if (ex.type === 'recall') insertPractice();
      const phase: Phase = ex.type === 'recall' ? 'Recall' : 'Practice';
      exerciseQuestions(ex, c).forEach((x) =>
        q(phase, ex.type === 'recall' ? 'recall' : 'practice', x, { source: ex.title, wordId: x.wordIds.length === 1 ? x.wordIds[0] : undefined }),
      );
    }
  }
  insertPractice();

  steps.push({
    key: 'banner:challenge',
    type: 'banner',
    phase: 'Challenge',
    title: `Session ${session.number} Challenge`,
    body: 'Ten questions on everything in this session. Mixed, and only from this session.',
  });
  buildChallenge(pool, rng, 10, c).forEach((x, i) => q('Challenge', 'challenge', { ...x, id: `challenge:${i}:${x.id}` }));

  return { session, steps, discoveryOrder };
}

/** Rough time estimate shown on the intro screen. */
export function estimateMinutes(plan: SessionPlan) {
  const seconds = plan.steps.reduce((t, s) => {
    if (s.type === 'question') {
      return t + (s.question.kind === 'match' ? 60 : s.question.kind.startsWith('type') ? 30 : 15);
    }
    return t + (s.type === 'idea' || s.type === 'family' ? 30 : 10);
  }, 0);
  const mins = Math.round(seconds / 60);
  const lo = Math.max(5, Math.floor(mins / 5) * 5);
  return `${lo}–${lo + 5} minutes`;
}
