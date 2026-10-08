/**
 * Question generators. Every question is built only from the word pool it is
 * given — the caller decides which sessions that pool may contain.
 */
import { content, headword, type Content, type Exercise, type Root, type Word } from '../content';
import { sample, shuffle, type Rng } from './rng';

export interface Option {
  id: string;
  label: string;
}

interface QBase {
  id: string;
  /** Words this question exercises — used for weak-word tracking. */
  wordIds: string[];
}

export type Question =
  | (QBase & {
      kind: 'choice';
      variant: 'meaning' | 'reverse' | 'root' | 'family' | 'context' | 'book' | 'odd-one-out' | 'complete-family';
      prompt: string;
      /** Large display text (word, root or sentence). */
      focus?: string;
      options: Option[];
      answerId: string;
      /** Other options that also count as correct (the book's key sometimes accepts two). */
      alsoCorrectIds?: string[];
      reveal: { title: string; body: string };
      rootId?: string;
      /** Extra context shown above the options, e.g. the rest of a word family. */
      chips?: string[];
    })
  | (QBase & { kind: 'yesno'; prompt: string; answer: boolean; labels?: [string, string]; source?: string })
  | (QBase & {
      kind: 'match';
      prompt: string;
      pairs: { key: string; wordId?: string; left: string; right: string }[];
      source?: string;
    })
  | (QBase & {
      kind: 'build';
      prompt: string;
      definition: string;
      parts: string[];
      blank: number;
      options: string[];
    })
  | (QBase & { kind: 'type-meaning'; wordId: string })
  | (QBase & { kind: 'type-word'; clue: string; answers: string[]; wordId?: string; source?: string })
  /** Self-assessed: think, reveal the book's answer, then say whether you had it. */
  | (QBase & { kind: 'reveal'; prompt: string; term: string; answer: string; source?: string });

export type QuestionKind = Question['kind'];

/** Shows the part of speech only when two words in a pool share a spelling. */
export function displayWord(w: Word, pool: Word[] = []) {
  const twin = pool.some((p) => p.id !== w.id && headword(p) === headword(w));
  return twin && w.partOfSpeech ? `${w.word} (${abbrev(w.partOfSpeech)})` : w.word;
}
const abbrev = (pos: string) =>
  pos
    .split(/,\s*/)
    .map((p) => ({ noun: 'n.', verb: 'v.', adjective: 'adj.', adverb: 'adv.' })[p] ?? p)
    .join('/');

function distinctBy<T>(items: T[], key: (t: T) => string) {
  const seen = new Set<string>();
  return items.filter((i) => {
    const k = key(i);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function others(word: Word, pool: Word[]) {
  return distinctBy(
    pool.filter((w) => w.id !== word.id && w.definition !== word.definition),
    (w) => w.definition,
  );
}

export function meaningQuestion(word: Word, pool: Word[], rng: Rng, id = `meaning:${word.id}`): Question {
  const distractors = sample(others(word, pool), 3, rng);
  return {
    id,
    kind: 'choice',
    variant: 'meaning',
    wordIds: [word.id],
    prompt: 'What does this word mean?',
    focus: displayWord(word, pool),
    options: shuffle([word, ...distractors], rng).map((w) => ({ id: w.id, label: w.definition })),
    answerId: word.id,
    reveal: { title: word.word, body: word.definition },
  };
}

export function reverseQuestion(word: Word, pool: Word[], rng: Rng, id = `reverse:${word.id}`): Question {
  const distractors = sample(
    distinctBy(
      pool.filter((w) => headword(w) !== headword(word) && w.definition !== word.definition),
      (w) => headword(w),
    ),
    3,
    rng,
  );
  return {
    id,
    kind: 'choice',
    variant: 'reverse',
    wordIds: [word.id],
    prompt: 'Which word fits this meaning?',
    focus: word.definition,
    options: shuffle([word, ...distractors], rng).map((w) => ({ id: w.id, label: w.word })),
    answerId: word.id,
    reveal: { title: word.word, body: word.definition },
  };
}

/**
 * "What does this root mean?" Wrong options come from the root's authored
 * distractors and from roots the learner has already met (never later ones).
 */
export function rootQuestion(root: Root, knownRoots: Root[], rng: Rng, id = `root:${root.id}`): Question {
  const pool = distinctBy(
    [...knownRoots.filter((r) => r.id !== root.id).map((r) => r.meaning), ...root.distractors],
    (m) => m.toLowerCase(),
  ).filter((m) => m.toLowerCase() !== root.meaning.toLowerCase());
  const wrong = sample(pool, 3, rng);
  const options = shuffle([root.meaning, ...wrong], rng).map((m) => ({ id: m, label: m }));
  return {
    id,
    kind: 'choice',
    variant: 'root',
    rootId: root.id,
    wordIds: [],
    prompt: 'What does this root mean?',
    focus: root.value,
    options,
    answerId: root.meaning,
    reveal: { title: `${root.value} = ${root.meaning}`, body: root.note ?? `${root.origin ?? ''} root`.trim() },
  };
}

/** "Which word is built on ALTER?" — correct answer from the family, others from outside it. */
export function familyQuestion(root: Root, family: Word[], pool: Word[], rng: Rng): Question | null {
  const familyIds = new Set(family.map((w) => w.id));
  const outsiders = pool.filter((w) => !familyIds.has(w.id) && !w.roots.includes(root.id));
  const insiders = family.filter((w) => pool.some((p) => p.id === w.id));
  if (!insiders.length || outsiders.length < 3) return null;
  const answer = sample(insiders, 1, rng)[0];
  const wrong = sample(distinctBy(outsiders, (w) => headword(w)), 3, rng);
  return {
    id: `family:${root.id}:${answer.id}`,
    kind: 'choice',
    variant: 'family',
    rootId: root.id,
    wordIds: [answer.id],
    prompt: `Which word is built on the root ${root.value.toUpperCase()} (${root.meaning})?`,
    options: shuffle([answer, ...wrong], rng).map((w) => ({ id: w.id, label: w.word })),
    answerId: answer.id,
    reveal: { title: answer.word, body: answer.definition },
  };
}

/** Blank the headword (and simple inflections) out of one of the book's examples. */
export function blankExample(example: string, word: Word): string | null {
  const hw = headword(word).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  const re = new RegExp(`\\b${hw}(s|es|d|ed)?\\b`, 'i');
  return re.test(example) ? example.replace(re, '_____') : null;
}

export function contextQuestion(word: Word, pool: Word[], rng: Rng): Question | null {
  const examples = word.examples.map((e) => blankExample(e, word)).filter((e): e is string => !!e);
  if (!examples.length) return null;
  const sentence = sample(examples, 1, rng)[0];
  const wrong = sample(
    distinctBy(pool.filter((w) => headword(w) !== headword(word) && w.definition !== word.definition), (w) => headword(w)),
    3,
    rng,
  );
  return {
    id: `context:${word.id}`,
    kind: 'choice',
    variant: 'context',
    wordIds: [word.id],
    prompt: 'Which word completes the sentence?',
    focus: sentence,
    options: shuffle([word, ...wrong], rng).map((w) => ({ id: w.id, label: headword(w) })),
    answerId: word.id,
    reveal: { title: word.word, body: word.definition },
  };
}

/** Word builder — only for words whose parts the source breaks down. */
export function buildQuestion(word: Word, pool: Word[], rng: Rng, c: Content = content): Question | null {
  if (!word.parts || word.parts.length < 2) return null;
  const rootValues = new Set(word.roots.map((r) => c.root(r).value.toLowerCase()));
  // Hide a part that is not itself a root (so the root is the given clue), else the last part.
  let blank = word.parts.findIndex((p, i) => i > 0 && !rootValues.has(p.toLowerCase()));
  if (blank < 0) blank = word.parts.length - 1;
  const correct = word.parts[blank];
  const partPool = distinctBy(
    pool.flatMap((w) => w.parts ?? []).filter((p) => p.toLowerCase() !== correct.toLowerCase()),
    (p) => p.toLowerCase(),
  );
  if (partPool.length < 2) return null;
  return {
    id: `build:${word.id}`,
    kind: 'build',
    wordIds: [word.id],
    prompt: 'Build the word.',
    definition: word.definition,
    parts: word.parts,
    blank,
    options: shuffle([correct, ...sample(partPool, 3, rng)], rng),
  };
}

export function matchQuestion(words: Word[], rng: Rng, id: string, pool: Word[] = words): Question {
  const pairs = shuffle(words, rng).map((w) => ({ key: w.id, wordId: w.id, left: displayWord(w, pool), right: w.definition }));
  return { id, kind: 'match', wordIds: words.map((w) => w.id), prompt: 'Match each word to its meaning.', pairs };
}

/** The book's own exercises, turned into one or more questions. */
export function exerciseQuestions(ex: Exercise, rng: Rng, c: Content = content, chunk = 5): Question[] {
  const session = c.session(ex.sessionId)!;
  const pool = c.wordsThrough(session.number);
  const ids = (wordId?: string) => (wordId ? [wordId] : []);
  switch (ex.type) {
    case 'match': {
      const rounds: Question[] = [];
      for (let i = 0; i < ex.pairs.length; i += chunk) {
        const slice = ex.pairs.slice(i, i + chunk);
        rounds.push({
          id: `${ex.id}:${i / chunk}`,
          kind: 'match',
          source: ex.title,
          wordIds: slice.flatMap((p) => ids(p.wordId)),
          prompt: ex.instructions ?? 'Match each word to its meaning.',
          pairs: slice.map((p, j) => ({
            key: `${i + j}`,
            wordId: p.wordId,
            left: p.wordId ? displayWord(c.word(p.wordId), pool) : p.word,
            right: p.clue,
          })),
        });
      }
      return rounds;
    }
    case 'yesno':
      return ex.items.map((it, i) => ({
        id: `${ex.id}:${i}`,
        kind: 'yesno',
        source: ex.title,
        wordIds: ids(it.wordId),
        prompt: it.question,
        answer: it.answer,
        labels: ex.labels,
      }));
    case 'recall':
      return ex.items.map((it, i) => ({
        id: `${ex.id}:${i}`,
        kind: 'type-word',
        source: ex.title,
        wordIds: ids(it.wordId),
        clue: it.clue,
        answers: it.answers,
        wordId: it.wordId,
      }));
    case 'choice':
      return ex.items.map((it, i) => {
        const word = it.wordId ? c.word(it.wordId) : undefined;
        return {
          id: `${ex.id}:${i}`,
          kind: 'choice',
          variant: 'book',
          wordIds: ids(it.wordId),
          prompt: ex.instructions ?? 'Choose the best answer.',
          focus: it.question,
          options: it.options.map((o) => ({ id: o, label: o })),
          answerId: it.answer,
          alsoCorrectIds: it.alsoCorrect,
          reveal: { title: [it.answer, ...(it.alsoCorrect ?? [])].join(' or '), body: word?.definition ?? '' },
        } satisfies Question;
      });
    case 'roots': {
      const meanings = distinctBy(ex.items.map((it) => it.meaning), (m) => m.toLowerCase());
      return ex.items.map((it, i) => {
        const wrong = sample(
          meanings.filter((m) => m.toLowerCase() !== it.meaning.toLowerCase()),
          3,
          rng,
        );
        return {
          id: `${ex.id}:${i}`,
          kind: 'choice',
          variant: 'root',
          rootId: it.rootId,
          wordIds: [],
          prompt: 'What does this root mean?',
          focus: it.root,
          options: shuffle([it.meaning, ...wrong], rng).map((m) => ({ id: m, label: m })),
          answerId: it.meaning,
          reveal: { title: `${it.root} = ${it.meaning}`, body: it.example ? `As in ${it.example}.` : '' },
        } satisfies Question;
      });
    }
    case 'teaser':
      return ex.items.map((it, i) => ({
        id: `${ex.id}:${i}`,
        kind: 'reveal',
        source: ex.title,
        wordIds: [],
        prompt: ex.instructions ?? 'Recognizing the roots, can you figure out the meaning?',
        term: it.term,
        answer: it.answer,
      }));
  }
}

/** "Which of these is NOT built on the same root?" — three family members, one outsider. */
export function oddOneOutQuestion(root: Root, family: Word[], pool: Word[], rng: Rng): Question | null {
  const insiders = distinctBy(family.filter((w) => pool.some((p) => p.id === w.id)), (w) => headword(w));
  const outsiders = pool.filter((w) => !w.roots.includes(root.id) && !family.some((f) => f.id === w.id));
  if (insiders.length < 3 || !outsiders.length) return null;
  const odd = sample(outsiders, 1, rng)[0];
  const three = sample(insiders, 3, rng);
  return {
    id: `odd:${root.id}:${odd.id}`,
    kind: 'choice',
    variant: 'odd-one-out',
    rootId: root.id,
    wordIds: [odd.id, ...three.map((w) => w.id)],
    prompt: 'Odd one out',
    focus: 'Which word is not built on the same root as the others?',
    options: shuffle([odd, ...three], rng).map((w) => ({ id: w.id, label: w.word })),
    answerId: odd.id,
    reveal: { title: odd.word, body: `The others share ${root.value.toUpperCase()} (${root.meaning}).` },
  };
}

/** Root + part of its family shown; pick the member that completes it. */
export function completeFamilyQuestion(root: Root, family: Word[], pool: Word[], rng: Rng): Question | null {
  const members = distinctBy(family.filter((w) => pool.some((p) => p.id === w.id)), (w) => headword(w));
  const outsiders = distinctBy(
    pool.filter((w) => !w.roots.includes(root.id) && !family.some((f) => f.id === w.id)),
    (w) => headword(w),
  );
  if (members.length < 3 || outsiders.length < 3) return null;
  const shuffled = shuffle(members, rng);
  const missing = shuffled[0];
  const shown = shuffled.slice(1, 4);
  return {
    id: `complete:${root.id}:${missing.id}`,
    kind: 'choice',
    variant: 'complete-family',
    rootId: root.id,
    wordIds: [missing.id],
    prompt: 'Complete the family',
    focus: `${root.value.toUpperCase()} · ${root.meaning}`,
    chips: shown.map((w) => w.word),
    options: shuffle([missing, ...sample(outsiders, 3, rng)], rng).map((w) => ({ id: w.id, label: w.word })),
    answerId: missing.id,
    reveal: { title: missing.word, body: missing.definition },
  };
}

/**
 * A mixed challenge drawn only from `pool` (and the roots/exercises of the
 * sessions those words belong to). Variety first: one of each type, round-robin.
 */
export function buildChallenge(pool: Word[], rng: Rng, count = 10, c: Content = content): Question[] {
  if (!pool.length) return [];
  const sessionIds = new Set(pool.map((w) => w.sessionId));
  const maxSession = Math.max(...pool.map((w) => c.session(w.sessionId)!.number));
  const sessions = c.sessions.filter((s) => sessionIds.has(s.id));
  const roots = sessions.flatMap((s) => c.rootsOf(s));
  const knownRoots = c.sessions.filter((s) => s.number <= maxSession).flatMap((s) => c.rootsOf(s));
  const exercises = sessions.flatMap((s) => s.exerciseIds.map((id) => c.exercise(id)));

  const words = shuffle(pool, rng);
  const take = <T,>(xs: (T | null)[]) => xs.filter((x): x is T => x !== null);

  const buckets: Question[][] = [
    words.map((w) => meaningQuestion(w, pool, rng, `ch-meaning:${w.id}`)),
    words.map((w) => reverseQuestion(w, pool, rng, `ch-reverse:${w.id}`)),
    shuffle(
      exercises.filter((e) => e.type === 'yesno' || e.type === 'choice').flatMap((e) => exerciseQuestions(e, rng, c)),
      rng,
    ),
    words.map((w) => ({ id: `ch-type:${w.id}`, kind: 'type-meaning' as const, wordIds: [w.id], wordId: w.id })),
    shuffle(
      exercises.filter((e) => e.type === 'recall').flatMap((e) => exerciseQuestions(e, rng, c)),
      rng,
    ),
    roots.map((r) => rootQuestion(r, knownRoots, rng, `ch-root:${r.id}`)),
    take(roots.map((r) => familyQuestion(r, c.familyOf(r.id, maxSession), pool, rng))),
    take(words.map((w) => buildQuestion(w, pool, rng, c))),
    take(words.map((w) => contextQuestion(w, pool, rng))),
  ];
  if (pool.length >= 4) buckets.splice(3, 0, [matchQuestion(sample(pool, 4, rng), rng, 'ch-match', pool)]);

  const order = shuffle(
    buckets.filter((b) => b.length),
    rng,
  ).map((b) => [...b]);
  const out: Question[] = [];
  const usedWords = new Map<string, number>();
  while (out.length < count && order.some((b) => b.length)) {
    for (const b of order) {
      if (out.length >= count) break;
      // Prefer a question about a word we have used least so far.
      b.sort((x, y) => load(x) - load(y));
      const q = b.shift();
      if (!q) continue;
      out.push(q);
      q.wordIds.forEach((id) => usedWords.set(id, (usedWords.get(id) ?? 0) + 1));
    }
  }
  function load(q: Question) {
    return q.wordIds.reduce((n, id) => n + (usedWords.get(id) ?? 0), 0);
  }
  return shuffle(out, rng);
}
