/**
 * Quick Play: short rounds outside the book's order, drawn only from sessions the learner has
 * finished. Each mode is a recipe over the existing question generators, so answers are marked,
 * explained and recorded exactly as they are in a session.
 *
 * A mode opens only when a full round can be built. Rounds are then always the same length, so
 * a personal best means the same thing every time.
 */
import { headword, type Root, type Word } from '../content';
import { buildChallenge, buildQuestion, reverseQuestion, rootQuestion, type Question } from './questions';
import { isSuffix } from './roots';
import { sample, shuffle, type Rng } from './rng';

export type QuickPlayMode = 'rush' | 'duel' | 'build' | 'mixed';

export interface ModeInfo {
  name: string;
  /** One line on the mode's card. */
  description: string;
  rounds: number;
  /** Seconds for the whole round, if timed. */
  seconds?: number;
  /** What the round needs, for the message shown while a mode is still closed. */
  needs: string;
}

export const MODES: Record<QuickPlayMode, ModeInfo> = {
  rush: {
    name: 'Root Rush',
    description: 'Eight roots, sixty seconds. Name what each one means before the clock runs out.',
    rounds: 8,
    seconds: 60,
    needs: '8 roots',
  },
  duel: {
    name: 'Definition Duel',
    description: 'You get the definition; find the word. The wrong answers come from the same families where they can.',
    rounds: 6,
    needs: '6 words',
  },
  build: {
    name: 'Build a Word',
    description: 'Put a word together from its parts, as the book splits it, or from the roots it is built on.',
    rounds: 5,
    needs: '5 words that can be built',
  },
  mixed: {
    name: 'Mixed Drill',
    description: 'Ten mixed questions: meanings, roots, families, context and recall.',
    rounds: 10,
    needs: 'one finished session',
  },
};

export const QUICK_PLAY_MODES = Object.keys(MODES) as QuickPlayMode[];

/** What a round may draw on: the words of finished sessions, and the roots those sessions teach. */
export interface Material {
  words: Word[];
  roots: Root[];
}

/** One question per word, never the same word twice in a round. */
const oncePerHeadword = (words: Word[]) => words.filter((w, i) => words.findIndex((x) => headword(x) === headword(w)) === i);

/** Root Rush asks root meanings; suffixes (-ist, "person who") make poor questions on their own. */
const rushRoots = (m: Material) => m.roots.filter((r) => !isSuffix(r));

function rootRush(m: Material, rng: Rng): Question[] {
  return sample(rushRoots(m), MODES.rush.rounds, rng).map((r) => rootQuestion(r, m.roots, rng, `rush:${r.id}`));
}

/** Words sharing a real root (not a suffix) with `word` — the "same family" distractors. */
function familyOf(word: Word, pool: Word[], rootsById: Map<string, Root>) {
  const own = word.roots.filter((id) => rootsById.has(id) && !isSuffix(rootsById.get(id)!));
  return pool.filter((w) => w.id !== word.id && headword(w) !== headword(word) && w.roots.some((id) => own.includes(id)));
}

function definitionDuel(m: Material, rng: Rng): Question[] {
  const rootsById = new Map(m.roots.map((r) => [r.id, r]));
  return sample(oncePerHeadword(m.words), MODES.duel.rounds, rng).map((w) => {
    const family = familyOf(w, m.words, rootsById);
    const distinct = new Set(family.map(headword)).size;
    return reverseQuestion(w, distinct >= 3 ? [w, ...family] : m.words, rng, `duel:${w.id}`);
  });
}

/**
 * "Which root completes this word?" The book's own method applied to a word built on two or more
 * reached roots: the roots are shown in the order the word lists them, one left blank. The blank
 * is never a suffix, and the wrong options are other reached roots.
 */
export function rootBuildQuestion(word: Word, roots: Root[], rng: Rng): Question | null {
  const byId = new Map(roots.map((r) => [r.id, r]));
  if (word.roots.length < 2 || !word.roots.every((id) => byId.has(id))) return null;
  const parts = word.roots.map((id) => byId.get(id)!);
  const blanks = parts.map((r, i) => (isSuffix(r) ? -1 : i)).filter((i) => i >= 0);
  if (!blanks.length) return null;
  const blank = sample(blanks, 1, rng)[0];
  const answer = parts[blank].value;
  const wrong = sample(
    [...new Set(roots.filter((r) => !isSuffix(r) && !parts.includes(r)).map((r) => r.value))].filter((v) => v !== answer),
    3,
    rng,
  );
  if (wrong.length < 3) return null;
  return {
    id: `build-roots:${word.id}`,
    kind: 'build',
    wordIds: [word.id],
    prompt: 'Build the word from its roots.',
    definition: word.definition,
    parts: parts.map((r) => r.value),
    blank,
    options: shuffle([answer, ...wrong], rng),
  };
}

/** Build a Word: the book's word-part breakdowns first (only 37 words have one), then roots. */
function buildAWord(m: Material, rng: Rng): Question[] {
  const words = shuffle(oncePerHeadword(m.words), rng);
  const fromParts = words.map((w) => buildQuestion(w, m.words, rng)).filter((q): q is Question => q !== null);
  const used = new Set(fromParts.map((q) => q.wordIds[0]));
  const fromRoots = words
    .filter((w) => !used.has(w.id))
    .map((w) => rootBuildQuestion(w, m.roots, rng))
    .filter((q): q is Question => q !== null);
  // Up to half from the book's parts, so the book's method always features when it can.
  const half = Math.ceil(MODES.build.rounds / 2);
  const picked = [...fromParts.slice(0, half), ...fromRoots];
  return shuffle([...picked, ...fromParts.slice(half)].slice(0, MODES.build.rounds), rng);
}

/** A full round for `mode`, or an empty list if the material can't fill one. */
export function quickPlayRound(mode: QuickPlayMode, m: Material, rng: Rng): Question[] {
  const round =
    mode === 'rush' ? rootRush(m, rng) : mode === 'duel' ? definitionDuel(m, rng) : mode === 'build' ? buildAWord(m, rng) : buildChallenge(m.words, rng, MODES.mixed.rounds);
  return round.length === MODES[mode].rounds ? round : [];
}

/** How much of what a mode needs the learner has, to say how far they are from opening it. */
export function supply(mode: QuickPlayMode, m: Material, rng: Rng): number {
  if (mode === 'rush') return rushRoots(m).length;
  if (mode === 'duel') return oncePerHeadword(m.words).length;
  if (mode === 'mixed') return m.words.length ? 1 : 0;
  return buildAWord(m, rng).length;
}
