/**
 * Pure transformation from parsed source YAML to the app's content bundle.
 * Kept free of file-system access so it can be unit-tested.
 */
import type {
  Book,
  ContentBundle,
  Exercise,
  GenerateMode,
  Root,
  Section,
  Session,
  SessionOutline,
  Word,
} from '../src/content/types.ts';

export interface RawBook {
  title: string;
  author: string;
  chapters: { number: number; title: string; sessions: [number, number]; test?: boolean }[];
}

interface RawWord {
  id?: string;
  word: string;
  pronunciation?: string;
  partOfSpeech?: string;
  definition: string;
  explanation?: string;
  idea?: { title: string; text: string };
  roots?: string[];
  parts?: string[];
  related?: string[];
  examples?: string[];
  keywords: (string | number)[][];
}

interface RawRoot {
  id?: string;
  value: string;
  meaning: string;
  origin?: string;
  note?: string;
  words?: string[];
  distractors?: string[];
}

type RawFlowItem =
  | { ideas: string[]; heading?: string }
  | { root: string; words: string[]; heading?: string }
  | { topic: string; roots?: string[]; words: string[] }
  | { words: string[]; heading?: string }
  | { pronounce: string[]; heading?: string }
  | { exercise: string }
  | { generate: GenerateMode; count?: number };

type WordRef = string | null;
type RawExercise =
  | { id: string; type: 'match'; title: string; instructions?: string; pairs: [WordRef, string][] }
  | {
      id: string;
      type: 'yesno';
      title: string;
      instructions?: string;
      labels?: [string | boolean, string | boolean];
      items: [WordRef, string, string | boolean][];
    }
  | { id: string; type: 'recall'; title: string; instructions?: string; items: [string | string[], string][] }
  | {
      id: string;
      type: 'choice';
      title: string;
      instructions?: string;
      items: { question: string; options: string[]; answer: string | string[]; word?: string }[];
    }
  | { id: string; type: 'roots'; title: string; instructions?: string; items: (string | null)[][] }
  | { id: string; type: 'teaser'; title: string; instructions?: string; items: [string, string][] };

export interface RawSession {
  number: number;
  chapter: number;
  kind?: 'lesson' | 'review';
  covers?: [number, number];
  scale?: { outOf: number; bands: { min: number; text: string }[] };
  title: string;
  subtitle?: string;
  intro?: string;
  teaser?: { prompt: string; items: string[] };
  words?: RawWord[];
  roots?: RawRoot[];
  flow: RawFlowItem[];
  exercises?: RawExercise[];
}

const GENERATE_MODES: GenerateMode[] = [
  'meaning', 'root', 'family', 'odd-one-out', 'complete-family', 'build', 'context', 'recall', 'challenge',
];

export const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/^to\s+/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** Root ids keep a leading/trailing hyphen so "-ist" (suffix) and "bi-" (prefix) stay distinct. */
export const rootSlug = (s: string) => {
  const t = s.trim().toLowerCase();
  const body = slug(t);
  return `${t.startsWith('-') ? 'suffix-' : ''}${body}${t.endsWith('-') ? '-prefix' : ''}`;
};

export const sessionId = (n: number) => `s${String(n).padStart(2, '0')}`;

const labelText = (v: unknown) => (v === true ? 'True' : v === false ? 'False' : String(v));

const asYes = (v: string | boolean, labels?: [string, string]) => {
  if (typeof v === 'boolean') return v;
  const t = String(v).trim().toLowerCase();
  if (labels && t === labels[0].toLowerCase()) return true;
  if (labels && t === labels[1].toLowerCase()) return false;
  if (['yes', 'true', 'same'].includes(t)) return true;
  if (['no', 'false', 'opposite'].includes(t)) return false;
  throw new Error(`cannot read "${v}" as an answer`);
};

export function buildContent(rawBook: RawBook, rawSessions: RawSession[]) {
  const warnings: string[] = [];

  // ---- Book outline -------------------------------------------------------
  const outline: SessionOutline[] = [];
  for (const ch of rawBook.chapters) {
    for (let n = ch.sessions[0]; n <= ch.sessions[1]; n++) {
      outline.push({ number: n, chapter: ch.number, imported: false, kind: ch.test ? 'test' : 'lesson' });
    }
  }
  outline.sort((a, b) => a.number - b.number);
  outline.forEach((s, i) => {
    if (s.number !== i + 1) throw new Error(`book.yaml: session numbering has a gap or overlap near Session ${s.number}`);
  });

  const book: Book = {
    title: rawBook.title,
    author: rawBook.author,
    chapters: rawBook.chapters.map((c) => ({
      number: c.number,
      title: c.title,
      sessionNumbers: outline.filter((s) => s.chapter === c.number).map((s) => s.number),
    })),
    outline,
  };

  const sorted = [...rawSessions].sort((a, b) => a.number - b.number);

  // Every word's home session, so a reference to a *later* word can be reported clearly.
  const homeOf = new Map<string, number>();
  for (const raw of sorted) {
    for (const w of raw.words ?? []) {
      for (const key of [w.id ?? slug(w.word), w.word.toLowerCase(), slug(w.word)]) {
        if (!homeOf.has(key)) homeOf.set(key, raw.number);
      }
    }
  }

  // ---- Sessions -----------------------------------------------------------
  const words: Word[] = [];
  const roots: Root[] = [];
  const exercises: Exercise[] = [];
  const sessions: Session[] = [];

  // Lookup tables only ever contain the current and *earlier* sessions,
  // so any reference to future content fails to resolve.
  const wordRef = new Map<string, Word>();
  const rootRef = new Map<string, Root>();

  for (const raw of sorted) {
    const sid = sessionId(raw.number);
    const where = `Session ${raw.number}`;
    const entry = outline.find((o) => o.number === raw.number);
    if (!entry) throw new Error(`${where}: not in book.yaml outline`);
    if (entry.chapter !== raw.chapter) throw new Error(`${where}: chapter ${raw.chapter} does not match outline (${entry.chapter})`);
    entry.imported = true;
    const kind = raw.kind ?? 'lesson';
    if (kind === 'review') {
      if (entry.kind !== 'test') throw new Error(`${where}: only comprehensive-test sessions may be "kind: review"`);
      if (raw.words?.length) throw new Error(`${where}: a review must not introduce new words`);
      if (!raw.covers || raw.covers[1] >= raw.number) throw new Error(`${where}: "covers" must be a range of earlier sessions`);
    }

    // Roots first (words reference them). A root revisited by a later session
    // keeps its original home and simply gains family members.
    const sessionRootIds: string[] = [];
    const rawRootTargets: [RawRoot, Root][] = [];
    // Roots declared in this session win when its words refer to a root by value
    // (the book uses e.g. "in-" both for "in" and for "not").
    const localRoots = new Map<string, Root>();
    for (const r of raw.roots ?? []) {
      const id = r.id ?? rootSlug(r.value);
      const existing = rootRef.get(id);
      const remember = (root: Root) => {
        localRoots.set(r.value, root);
        localRoots.set(rootSlug(r.value), root);
        localRoots.set(id, root);
      };
      if (existing) {
        if (existing.sessionId === sid) throw new Error(`${where}: root "${id}" is defined twice`);
        if (!meaningsOverlap(existing.meaning, r.meaning)) {
          warnings.push(`${where}: root "${id}" was "${existing.meaning}" in an earlier session, here "${r.meaning}" (kept the earlier meaning)`);
        }
        for (const d of r.distractors ?? []) if (!existing.distractors.includes(d)) existing.distractors.push(d);
        rawRootTargets.push([r, existing]);
        remember(existing);
        continue;
      }
      const root: Root = {
        id,
        value: r.value,
        meaning: r.meaning,
        origin: r.origin,
        note: r.note,
        sessionId: sid,
        wordIds: [],
        distractors: r.distractors ?? [],
      };
      rootRef.set(id, root);
      sessionRootIds.push(id);
      rawRootTargets.push([r, root]);
      remember(root);
    }

    const local = new Map<string, Word>();
    const sessionWords: Word[] = (raw.words ?? []).map((w) => {
      let id = w.id ?? slug(w.word);
      // A word the book lists again in a later session gets its own id (it is linked back via revisitOf).
      if (wordRef.has(id) && !w.id) id = `${id}-${sid}`;
      if (wordRef.has(id) || local.has(id)) throw new Error(`${where}: word id "${id}" is already used; give this word an explicit id`);
      if (!w.definition) throw new Error(`${where}: "${w.word}" has no definition`);
      const keywords = (w.keywords ?? []).map((g) => g.map((k) => String(k).toLowerCase()));
      if (!keywords.length || keywords.some((g) => !g.length)) {
        throw new Error(`${where}: "${w.word}" needs recall keywords (list of keyword groups)`);
      }
      const word: Word = {
        id,
        word: w.word,
        sessionId: sid,
        pronunciation: w.pronunciation,
        partOfSpeech: w.partOfSpeech,
        definition: w.definition,
        explanation: w.explanation,
        idea: w.idea,
        roots: [],
        parts: w.parts,
        relatedWords: [],
        examples: w.examples ?? [],
        keywords,
      };
      // The book occasionally re-lists a word taught earlier; link it to the original.
      const earlier = words.find((x) => x.word.replace(/^to\s+/i, '').toLowerCase() === w.word.replace(/^to\s+/i, '').toLowerCase());
      if (earlier) word.revisitOf = earlier.revisitOf ?? earlier.id;
      wordRef.set(id, word);
      if (!wordRef.has(w.word.toLowerCase())) wordRef.set(w.word.toLowerCase(), word);
      local.set(id, word);
      local.set(w.word.toLowerCase(), word);
      local.set(slug(w.word), word);
      return word;
    });

    // This session's own words win, so a re-listed word resolves to its local copy.
    const findWord = (ref: string) =>
      local.get(ref) ??
      local.get(ref.toLowerCase()) ??
      local.get(slug(ref)) ??
      wordRef.get(ref) ??
      wordRef.get(ref.toLowerCase()) ??
      wordRef.get(slug(ref));
    const futureError = (ref: string, ctx: string) => {
      const later = homeOf.get(ref) ?? homeOf.get(ref.toLowerCase()) ?? homeOf.get(slug(ref));
      return new Error(
        later && later > raw.number
          ? `${where}: ${ctx} refers to "${ref}", which is taught later (Session ${later})`
          : `${where}: ${ctx} refers to "${ref}", which is not in this or an earlier session`,
      );
    };
    /** "synonyms" → synonym, "alleviating" → alleviate: only when that base word exists. */
    const inflectionOf = (ref: string) => {
      const t = ref.toLowerCase();
      const bases = [t.replace(/es$/, ''), t.replace(/s$/, ''), t.replace(/ing$/, 'e'), t.replace(/ing$/, '')];
      for (const b of bases) if (b !== t) {
        const w = findWord(b);
        if (w) return w;
      }
      return undefined;
    };
    const resolveWord = (ref: string, ctx: string) => {
      const w = findWord(String(ref));
      if (!w) throw futureError(String(ref), ctx);
      return w;
    };
    /**
     * Exercise items are the book's printed text. When the book asks for a word it
     * only formally lists later, the item stays plain text — it is never linked to
     * (and so never unlocks) the later word.
     */
    const optionalWord = (ref: string | null | undefined, ctx: string): Word | undefined => {
      if (ref === null || ref === undefined || ref === '') return undefined;
      const w = findWord(String(ref)) ?? inflectionOf(String(ref));
      if (w) return w;
      const later = homeOf.get(String(ref).toLowerCase()) ?? homeOf.get(slug(String(ref)));
      if (later && later > raw.number) warnings.push(`${where}: ${ctx} asks for "${ref}", which the book lists in Session ${later}; kept as text`);
      return undefined;
    };
    const resolveRoot = (ref: string, ctx: string) => {
      const r =
        localRoots.get(ref) ?? localRoots.get(rootSlug(ref)) ?? rootRef.get(ref) ?? rootRef.get(rootSlug(ref)) ?? rootRef.get(slug(ref));
      if (!r) throw new Error(`${where}: ${ctx} refers to root "${ref}", which is not in this or an earlier session`);
      return r;
    };

    // Word ↔ root links.
    (raw.words ?? []).forEach((w, i) => {
      const word = sessionWords[i];
      word.roots = (w.roots ?? []).map((r) => resolveRoot(r, `"${w.word}".roots`).id);
      word.relatedWords = (w.related ?? []).map((r) => resolveWord(r, `"${w.word}".related`).id);
    });
    for (const [r, root] of rawRootTargets) {
      for (const ref of r.words ?? []) {
        const id = resolveWord(ref, `root "${r.value}"`).id;
        if (!root.wordIds.includes(id)) root.wordIds.push(id);
      }
    }
    for (const word of sessionWords) {
      for (const rid of word.roots) {
        const root = rootRef.get(rid)!;
        // A root from an earlier session may gain family members here; the UI
        // only shows members from sessions the learner has unlocked.
        if (!root.wordIds.includes(word.id)) root.wordIds.push(word.id);
      }
    }
    // Words that share a root are related to one another.
    for (const word of sessionWords) {
      for (const rid of word.roots) {
        for (const other of rootRef.get(rid)!.wordIds) {
          if (other !== word.id && !word.relatedWords.includes(other)) word.relatedWords.push(other);
        }
      }
    }

    // Exercises.
    const exById = new Map<string, Exercise>();
    for (const e of raw.exercises ?? []) {
      const id = `${sid}-${e.id}`;
      const ctx = `exercise "${e.id}"`;
      if (exById.has(e.id)) throw new Error(`${where}: duplicate exercise id "${e.id}"`);
      const base = { id, sessionId: sid, title: e.title, instructions: e.instructions };
      let ex: Exercise;
      if (e.type === 'match') {
        ex = {
          ...base,
          type: 'match',
          pairs: e.pairs.map(([w, clue]) => {
            const word = optionalWord(w, ctx);
            if (!word) warnings.push(`${where}: ${ctx} pairs "${w}" with no known word`);
            return { wordId: word?.id, word: word ? word.word : String(w), clue: String(clue) };
          }),
        };
      } else if (e.type === 'yesno') {
        // YAML reads `[True, False]` as booleans; labels are always display text.
        const labels = e.labels ? ([labelText(e.labels[0]), labelText(e.labels[1])] as [string, string]) : undefined;
        ex = {
          ...base,
          type: 'yesno',
          labels,
          items: e.items.map(([w, question, a]) => {
            try {
              return { wordId: optionalWord(w, ctx)?.id, question: String(question), answer: asYes(a, labels) };
            } catch (err) {
              throw new Error(`${where}: ${ctx}: ${(err as Error).message}`);
            }
          }),
        };
      } else if (e.type === 'recall') {
        ex = {
          ...base,
          type: 'recall',
          items: e.items.map(([ans, clue]) => {
            const answers = (Array.isArray(ans) ? ans : String(ans).split('|')).map((a) => String(a).trim());
            const word = answers.map((a) => optionalWord(a, ctx)).find(Boolean);
            const answerTexts = answers.map((a) => optionalWord(a, ctx)?.word.replace(/^to\s+/i, '') ?? a);
            return { clue: String(clue), answers: answerTexts, wordId: word?.id };
          }),
        };
      } else if (e.type === 'choice') {
        ex = {
          ...base,
          type: 'choice',
          items: e.items.map((it) => {
            const answers = (Array.isArray(it.answer) ? it.answer : [it.answer]).map(String);
            for (const a of answers) {
              if (!it.options.map(String).includes(a)) throw new Error(`${where}: ${ctx}: answer "${a}" is not one of the options`);
            }
            // Options are printed as the book has them (a wrong option may be a word taught later).
            return {
              question: it.question,
              options: it.options.map(String),
              answer: answers[0],
              alsoCorrect: answers.length > 1 ? answers.slice(1) : undefined,
              wordId: optionalWord(it.word ?? answers[0], ctx)?.id,
            };
          }),
        };
      } else if (e.type === 'roots') {
        ex = {
          ...base,
          type: 'roots',
          items: e.items.map(([root, meaning, example]) => {
            const r =
              localRoots.get(String(root)) ?? localRoots.get(rootSlug(String(root))) ?? rootRef.get(rootSlug(String(root))) ?? rootRef.get(String(root));
            // The example column is printed book text; it may name a word the book teaches later.
            return { root: String(root), meaning: String(meaning), example: example ? String(example) : undefined, rootId: r?.id };
          }),
        };
      } else if (e.type === 'teaser') {
        ex = { ...base, type: 'teaser', items: e.items.map(([term, answer]) => ({ term: String(term), answer: String(answer) })) };
      } else {
        throw new Error(`${where}: exercise "${(e as { id: string }).id}" has unknown type`);
      }
      exById.set(e.id, ex);
      exercises.push(ex);
    }

    // Flow → sections, in the book's order.
    const introduced = new Set<string>();
    const sections: Section[] = raw.flow.map((item, i): Section => {
      const ctx = `flow[${i}]`;
      const introduce = (refs: string[]) => {
        const ids = refs.map((w) => resolveWord(w, ctx).id);
        for (const id of ids) {
          if (wordRef.get(id)!.sessionId !== sid) throw new Error(`${where}: ${ctx} introduces "${id}", which belongs to an earlier session`);
          introduced.add(id);
        }
        return ids;
      };
      if ('ideas' in item) return { kind: 'ideas', heading: item.heading, wordIds: introduce(item.ideas) };
      if ('topic' in item) {
        return {
          kind: 'topic',
          heading: item.topic,
          rootIds: (item.roots ?? []).map((r) => resolveRoot(r, ctx).id),
          wordIds: introduce(item.words ?? []),
        };
      }
      if ('root' in item) {
        return { kind: 'topic', heading: item.heading, rootIds: [resolveRoot(item.root, ctx).id], wordIds: introduce(item.words) };
      }
      if ('pronounce' in item) {
        return { kind: 'pronounce', heading: item.heading, wordIds: item.pronounce.map((w) => resolveWord(w, ctx).id) };
      }
      if ('words' in item) return { kind: 'words', heading: item.heading, wordIds: introduce(item.words) };
      if ('exercise' in item) {
        const ex = exById.get(item.exercise);
        if (!ex) throw new Error(`${where}: ${ctx} refers to unknown exercise "${item.exercise}"`);
        return { kind: 'exercise', exerciseId: ex.id };
      }
      if ('generate' in item) {
        if (kind !== 'review') throw new Error(`${where}: ${ctx}: "generate" is only for review sessions`);
        if (!GENERATE_MODES.includes(item.generate)) throw new Error(`${where}: ${ctx}: unknown generate mode "${item.generate}"`);
        return { kind: 'generate', mode: item.generate, count: item.count ?? 5 };
      }
      throw new Error(`${where}: ${ctx} is not one of ideas / topic / words / pronounce / exercise / generate`);
    });

    for (const w of sessionWords) {
      if (!introduced.has(w.id)) throw new Error(`${where}: "${w.word}" is never introduced in the flow (add it to an ideas/topic/words section)`);
      if (w.parts) {
        const joined = w.parts.join('').replace(/\s+/g, '').toLowerCase();
        const target = w.word.replace(/^to\s+/, '').replace(/\s+/g, '').toLowerCase();
        if (joined !== target) warnings.push(`${where}: parts of "${w.word}" (${w.parts.join(' + ')}) do not spell the word`);
      }
    }
    for (const ex of exById.values()) {
      if (!sections.some((s) => s.kind === 'exercise' && s.exerciseId === ex.id)) {
        warnings.push(`${where}: exercise "${ex.id}" is defined but not placed in the flow`);
      }
    }

    words.push(...sessionWords);
    roots.push(...sessionRootIds.map((id) => rootRef.get(id)!));
    sessions.push({
      id: sid,
      number: raw.number,
      chapter: raw.chapter,
      kind,
      covers: raw.covers,
      scale: raw.scale,
      title: raw.title,
      subtitle: raw.subtitle,
      intro: raw.intro,
      teaser: raw.teaser,
      sections,
      wordIds: sessionWords.map((w) => w.id),
      rootIds: sessionRootIds,
      exerciseIds: [...exById.values()].map((e) => e.id),
    });
  }

  const bundle: ContentBundle = { book, sessions, words, roots, exercises };
  return { bundle, warnings };
}

/** Sessions must be imported contiguously from Session 1 — the journey cannot skip. */
export function assertContiguous(bundle: ContentBundle) {
  bundle.sessions.forEach((s, i) => {
    if (s.number !== i + 1) throw new Error(`Session ${i + 1} is missing; sessions must be imported in order without gaps`);
  });
}

const STOP = new Set(['to', 'a', 'an', 'the', 'of', 'or', 'and', 'prefix', 'suffix', 'noun', 'adjective', 'verb', 'etc']);
const meaningWords = (m: string) => m.toLowerCase().split(/[^a-z]+/).filter((w) => w && !STOP.has(w));
/** Two wordings of one root ("before" / "before, beforehand") share at least one content word. */
const meaningsOverlap = (a: string, b: string) => {
  const A = new Set(meaningWords(a));
  return meaningWords(b).some((w) => A.has(w)) || meaningWords(a).length === 0 || meaningWords(b).length === 0;
};
