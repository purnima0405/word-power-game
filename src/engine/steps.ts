/**
 * Turns one session into an ordered list of playable steps.
 *
 * The order of discovery and of the book's exercises comes straight from the
 * session's `sections` (i.e. the book). The app adds its own games — word
 * builder, context, typed recall — in the practice block, and a final
 * challenge, all built only from this session's words.
 *
 * Comprehensive reviews (Sessions 18, 38, 47) introduce nothing: they run the
 * book's test, then app-generated questions over the sessions they cover.
 */
import { content, type Content, type GenerateMode, type Session, type Word } from '../content';
import {
  buildChallenge,
  buildQuestion,
  completeFamilyQuestion,
  contextQuestion,
  exerciseQuestions,
  familyQuestion,
  meaningQuestion,
  oddOneOutQuestion,
  reverseQuestion,
  rootQuestion,
  type Question,
} from './questions';
import { createRng, shuffle, type Rng } from './rng';

export type Phase = 'Discover' | 'Roots' | 'Practice' | 'Recall' | 'Challenge' | 'Review';

/** How a step's answer counts toward the session score. */
export type ScoreCategory = 'meaning' | 'root' | 'family' | 'context' | 'practice' | 'recall' | 'challenge';

export type Step =
  | { key: string; type: 'intro'; phase: Phase }
  | { key: string; type: 'idea'; phase: Phase; wordId: string }
  | { key: string; type: 'word'; phase: Phase; wordId: string; rootId?: string }
  | { key: string; type: 'topic'; phase: Phase; heading: string }
  | { key: string; type: 'family'; phase: Phase; rootId: string }
  | { key: string; type: 'pronounce'; phase: Phase; wordIds: string[] }
  | { key: string; type: 'banner'; phase: Phase; title: string; body: string }
  | { key: string; type: 'question'; phase: Phase; category: ScoreCategory; question: Question; source?: string; wordId?: string };

export interface SessionPlan {
  session: Session;
  steps: Step[];
  /** Ordered word ids as discovered — drives "Word 4 of 12". */
  discoveryOrder: string[];
  /** Root ids in the order they are quizzed — drives "Root 2 of 5". */
  rootOrder: string[];
  /** Reviews only: every word the review may test, in book order. */
  reviewWordIds: string[];
}

const MAX_CONTEXT = 5;
/** Family trees are shown only when a root has enough members to be worth exploring. */
const MIN_FAMILY = 3;

export function planSession(session: Session, seed: number, c: Content = content): SessionPlan {
  return session.kind === 'review' ? planReview(session, seed, c) : planLesson(session, seed, c);
}

function planLesson(session: Session, seed: number, c: Content): SessionPlan {
  const rng = createRng(`${session.id}:${seed}`);
  // A drill session (e.g. the book's Session 37) teaches no new words: its pool is
  // the words its exercises test, all from earlier sessions.
  const drill = session.wordIds.length === 0;
  const pool = drill ? exerciseWords(session, c) : c.wordsOf(session);
  const knownRoots = c.sessions.filter((s) => s.number <= session.number).flatMap((s) => c.rootsOf(s));
  const steps: Step[] = [{ key: 'intro', type: 'intro', phase: 'Discover' }];
  const discoveryOrder: string[] = [];
  const rootOrder: string[] = [];
  let practiceInserted = false;

  const q = (phase: Phase, category: ScoreCategory, question: Question, extra: Partial<Step> = {}) =>
    steps.push({ key: question.id, type: 'question', phase, category, question, ...extra } as Step);

  const discover = (id: string, opts: { idea?: boolean; rootId?: string } = {}) => {
    discoveryOrder.push(id);
    if (opts.idea && c.word(id).idea) steps.push({ key: `idea:${id}`, type: 'idea', phase: 'Discover', wordId: id });
    steps.push({ key: `word:${id}`, type: 'word', phase: 'Discover', wordId: id, rootId: opts.rootId });
    if (pool.length >= 4) q('Discover', 'meaning', meaningQuestion(c.word(id), pool, rng), { wordId: id });
  };

  const insertPractice = () => {
    if (practiceInserted) return;
    practiceInserted = true;
    // Drill sessions are made of the book's own tests; no per-word practice block.
    if (drill) return;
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

  for (const [i, section] of session.sections.entries()) {
    if (section.kind === 'ideas') {
      section.wordIds.forEach((id) => discover(id, { idea: true }));
    } else if (section.kind === 'words') {
      if (section.heading) steps.push({ key: `topic:${i}`, type: 'topic', phase: 'Discover', heading: section.heading });
      section.wordIds.forEach((id) => discover(id));
    } else if (section.kind === 'topic') {
      if (section.heading) steps.push({ key: `topic:${i}`, type: 'topic', phase: 'Discover', heading: section.heading });
      for (const rootId of section.rootIds) {
        const root = c.root(rootId);
        rootOrder.push(rootId);
        q('Roots', 'root', rootQuestion(root, knownRoots, rng, `root:${rootId}:${i}`));
        if (c.familyOf(rootId, session.number).length >= MIN_FAMILY) {
          steps.push({ key: `family:${rootId}:${i}`, type: 'family', phase: 'Roots', rootId });
        }
      }
      const single = section.rootIds.length === 1 ? section.rootIds[0] : undefined;
      section.wordIds.forEach((id) => {
        const rootId = single ?? section.rootIds.find((r) => c.word(id).roots.includes(r));
        discover(id, { rootId });
      });
    } else if (section.kind === 'pronounce') {
      steps.push({ key: `pronounce:${i}`, type: 'pronounce', phase: 'Practice', wordIds: section.wordIds });
    } else if (section.kind === 'exercise') {
      const ex = c.exercise(section.exerciseId);
      // The book's recall test comes after the app's practice games.
      if (ex.type === 'recall') insertPractice();
      const phase: Phase = ex.type === 'recall' ? 'Recall' : ex.type === 'roots' ? 'Roots' : 'Practice';
      const category: ScoreCategory = ex.type === 'recall' ? 'recall' : ex.type === 'roots' ? 'root' : 'practice';
      exerciseQuestions(ex, rng, c).forEach((x) =>
        q(phase, category, x, { source: ex.title, wordId: x.wordIds.length === 1 ? x.wordIds[0] : undefined }),
      );
    }
  }
  insertPractice();

  const challenge = buildChallenge(pool, rng, 10, c);
  if (challenge.length) {
    steps.push({
      key: 'banner:challenge',
      type: 'banner',
      phase: 'Challenge',
      title: `Session ${session.number} Challenge`,
      body: drill
        ? 'Ten questions on the words these drills cover.'
        : 'Ten questions on everything in this session. Mixed, and only from this session.',
    });
    challenge.forEach((x, i) => q('Challenge', 'challenge', { ...x, id: `challenge:${i}:${x.id}` }));
  }

  return { session, steps, discoveryOrder, rootOrder, reviewWordIds: [] };
}

/** Words a session's exercises refer to, in book order. */
function exerciseWords(session: Session, c: Content): Word[] {
  const ids = new Set<string>();
  for (const id of session.exerciseIds) {
    const ex = c.exercise(id);
    const items: { wordId?: string }[] = ex.type === 'match' ? ex.pairs : ex.type === 'roots' || ex.type === 'teaser' ? [] : ex.items;
    items.forEach((it) => it.wordId && ids.add(it.wordId));
  }
  return c.sessions.flatMap((s) => s.wordIds).filter((id) => ids.has(id)).map((id) => c.word(id));
}

// ---- Comprehensive reviews -----------------------------------------------------------

const MODE_TITLES: Record<GenerateMode, [string, string]> = {
  meaning: ['Meanings', 'Do you still know what they mean?'],
  root: ['Roots', 'The building blocks behind the words.'],
  family: ['Word families', 'Which words grow from which roots?'],
  'odd-one-out': ['Odd one out', 'Three words share a root. One does not.'],
  'complete-family': ['Complete the family', 'Find the missing member.'],
  build: ['Word builder', 'Put the pieces back together.'],
  context: ['In context', 'Sentences from the book, with a word missing.'],
  recall: ['Recall', 'No options — explain it in your own words.'],
  challenge: ['Final challenge', 'Mixed questions from everything covered.'],
};

const MODE_CATEGORY: Record<GenerateMode, ScoreCategory> = {
  meaning: 'meaning',
  root: 'root',
  family: 'family',
  'odd-one-out': 'family',
  'complete-family': 'family',
  build: 'practice',
  context: 'context',
  recall: 'recall',
  challenge: 'challenge',
};

function planReview(session: Session, seed: number, c: Content): SessionPlan {
  const rng = createRng(`${session.id}:${seed}`);
  const [from, to] = session.covers!;
  const covered = c.sessions.filter((s) => s.number >= from && s.number <= to);
  const pool = covered.flatMap((s) => c.wordsOf(s));
  // Every root the covered words are built on — including roots first taught earlier.
  const roots = [...new Map(covered.flatMap((s) => c.rootsUsedBy(s)).map((r) => [r.id, r])).values()];
  const knownRoots = c.sessions.filter((s) => s.number <= to).flatMap((s) => c.rootsOf(s));
  const steps: Step[] = [{ key: 'intro', type: 'intro', phase: 'Review' }];
  const used = new Set<string>();

  const q = (phase: Phase, category: ScoreCategory, question: Question, extra: Partial<Step> = {}) => {
    if (used.has(question.id)) return false;
    used.add(question.id);
    steps.push({ key: question.id, type: 'question', phase, category, question, ...extra } as Step);
    return true;
  };

  for (const [i, section] of session.sections.entries()) {
    if (section.kind === 'exercise') {
      const ex = c.exercise(section.exerciseId);
      const category: ScoreCategory =
        ex.type === 'recall' ? 'recall' : ex.type === 'roots' ? 'root' : ex.type === 'teaser' ? 'context' : 'meaning';
      exerciseQuestions(ex, rng, c).forEach((x) =>
        q('Review', category, { ...x, id: `${i}:${x.id}` }, { source: ex.title, wordId: x.wordIds.length === 1 ? x.wordIds[0] : undefined }),
      );
    } else if (section.kind === 'generate') {
      const made = generate(section.mode, section.count, pool, roots, knownRoots, to, rng, c);
      if (!made.length) continue;
      const [title, body] = MODE_TITLES[section.mode];
      steps.push({ key: `banner:${i}`, type: 'banner', phase: section.mode === 'challenge' ? 'Challenge' : 'Review', title, body });
      made.forEach((x, j) =>
        q(section.mode === 'challenge' ? 'Challenge' : 'Review', MODE_CATEGORY[section.mode], { ...x, id: `${i}:${j}:${x.id}` }, {
          wordId: x.wordIds.length === 1 ? x.wordIds[0] : undefined,
        }),
      );
    }
  }

  return { session, steps, discoveryOrder: [], rootOrder: [], reviewWordIds: pool.map((w) => w.id) };
}

function generate(
  mode: GenerateMode,
  count: number,
  pool: Word[],
  roots: ReturnType<Content['rootsOf']>,
  knownRoots: ReturnType<Content['rootsOf']>,
  upto: number,
  rng: Rng,
  c: Content,
): Question[] {
  const words = shuffle(pool, rng);
  const families = shuffle(roots, rng).map((r) => [r, c.familyOf(r.id, upto)] as const);
  const take = (xs: (Question | null)[]) => xs.filter((x): x is Question => !!x).slice(0, count);
  switch (mode) {
    case 'meaning':
      return words.slice(0, count).map((w, i) => (i % 2 ? reverseQuestion(w, pool, rng) : meaningQuestion(w, pool, rng)));
    case 'root':
      return shuffle(roots, rng)
        .slice(0, count)
        .map((r) => rootQuestion(r, knownRoots, rng));
    case 'family':
      return take(families.map(([r, fam]) => familyQuestion(r, fam, pool, rng)));
    case 'odd-one-out':
      return take(families.map(([r, fam]) => oddOneOutQuestion(r, fam, pool, rng)));
    case 'complete-family':
      return take(families.map(([r, fam]) => completeFamilyQuestion(r, fam, pool, rng)));
    case 'build':
      return take(words.map((w) => buildQuestion(w, pool, rng, c)));
    case 'context':
      return take(words.map((w) => contextQuestion(w, pool, rng)));
    case 'recall':
      return words.slice(0, count).map((w) => ({ id: `type:${w.id}`, kind: 'type-meaning' as const, wordIds: [w.id], wordId: w.id }));
    case 'challenge':
      return buildChallenge(pool, rng, count, c);
  }
}

/** Rough time estimate shown on the intro screen. */
/** Rough seconds a learner spends on one step. */
export function stepSeconds(s: Step) {
  if (s.type === 'question') {
    return s.question.kind === 'match' ? 60 : s.question.kind.startsWith('type') ? 30 : 15;
  }
  return s.type === 'idea' || s.type === 'family' ? 30 : 10;
}

export function estimateMinutes(plan: SessionPlan) {
  const seconds = plan.steps.reduce((t, s) => t + stepSeconds(s), 0);
  const mins = Math.round(seconds / 60);
  const lo = Math.max(5, Math.floor(mins / 5) * 5);
  return `${lo}–${lo + 5} minutes`;
}
