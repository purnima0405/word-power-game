/**
 * Pure transformation from parsed source YAML to the app's content bundle.
 * Kept free of file-system access so it can be unit-tested.
 */
import type {
  Book,
  ContentBundle,
  Exercise,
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
  words: string[];
  distractors?: string[];
}

type RawFlowItem =
  | { ideas: string[]; heading?: string }
  | { root: string; words: string[] }
  | { pronounce: string[]; heading?: string }
  | { exercise: string };

type RawExercise =
  | { id: string; type: 'match'; title: string; instructions?: string; pairs: [string, string][] }
  | { id: string; type: 'yesno'; title: string; instructions?: string; items: [string, string, string | boolean][] }
  | { id: string; type: 'recall'; title: string; instructions?: string; items: [string, string][] };

export interface RawSession {
  number: number;
  chapter: number;
  title: string;
  subtitle?: string;
  intro?: string;
  teaser?: { prompt: string; items: string[] };
  words: RawWord[];
  roots?: RawRoot[];
  flow: RawFlowItem[];
  exercises?: RawExercise[];
}

export const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/^to\s+/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

export const sessionId = (n: number) => `s${String(n).padStart(2, '0')}`;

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

  // ---- Sessions -----------------------------------------------------------
  const words: Word[] = [];
  const roots: Root[] = [];
  const exercises: Exercise[] = [];
  const sessions: Session[] = [];

  // Lookup tables only ever contain the current and *earlier* sessions,
  // so any reference to future content fails to resolve.
  const wordRef = new Map<string, Word>();
  const rootRef = new Map<string, Root>();

  const sorted = [...rawSessions].sort((a, b) => a.number - b.number);
  for (const raw of sorted) {
    const sid = sessionId(raw.number);
    const where = `Session ${raw.number}`;
    const entry = outline.find((o) => o.number === raw.number);
    if (!entry) throw new Error(`${where}: not in book.yaml outline`);
    if (entry.chapter !== raw.chapter) throw new Error(`${where}: chapter ${raw.chapter} does not match outline (${entry.chapter})`);
    entry.imported = true;

    // Roots first (words reference them).
    const sessionRoots: Root[] = (raw.roots ?? []).map((r) => {
      const id = r.id ?? slug(r.value);
      if (rootRef.has(id)) throw new Error(`${where}: root "${id}" is already defined in an earlier session`);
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
      return root;
    });

    const sessionWords: Word[] = raw.words.map((w) => {
      const id = w.id ?? slug(w.word);
      if (wordRef.has(id)) throw new Error(`${where}: word id "${id}" is not unique`);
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
      wordRef.set(id, word);
      wordRef.set(w.word.toLowerCase(), word);
      return word;
    });

    const resolveWord = (ref: string, ctx: string) => {
      const w = wordRef.get(ref) ?? wordRef.get(String(ref).toLowerCase()) ?? wordRef.get(slug(String(ref)));
      if (!w) throw new Error(`${where}: ${ctx} refers to "${ref}", which is not in this or an earlier session`);
      return w;
    };
    const resolveRoot = (ref: string, ctx: string) => {
      const r = rootRef.get(ref) ?? rootRef.get(slug(ref));
      if (!r) throw new Error(`${where}: ${ctx} refers to root "${ref}", which is not in this or an earlier session`);
      return r;
    };

    // Word ↔ root links.
    raw.words.forEach((w, i) => {
      const word = sessionWords[i];
      word.roots = (w.roots ?? []).map((r) => resolveRoot(r, `"${w.word}".roots`).id);
      word.relatedWords = (w.related ?? []).map((r) => resolveWord(r, `"${w.word}".related`).id);
    });
    (raw.roots ?? []).forEach((r, i) => {
      sessionRoots[i].wordIds = r.words.map((ref) => resolveWord(ref, `root "${r.value}"`).id);
    });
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
      if (exById.has(e.id)) throw new Error(`${where}: duplicate exercise id "${e.id}"`);
      let ex: Exercise;
      if (e.type === 'match') {
        ex = { id, sessionId: sid, type: 'match', title: e.title, instructions: e.instructions,
          pairs: e.pairs.map(([w, clue]) => ({ wordId: resolveWord(w, `exercise "${e.id}"`).id, clue })) };
      } else if (e.type === 'yesno') {
        ex = { id, sessionId: sid, type: 'yesno', title: e.title, instructions: e.instructions,
          items: e.items.map(([w, question, a]) => ({
            wordId: resolveWord(w, `exercise "${e.id}"`).id,
            question,
            answer: a === true || String(a).toLowerCase() === 'yes',
          })) };
      } else if (e.type === 'recall') {
        ex = { id, sessionId: sid, type: 'recall', title: e.title, instructions: e.instructions,
          items: e.items.map(([w, clue]) => ({ wordId: resolveWord(w, `exercise "${e.id}"`).id, clue })) };
      } else {
        throw new Error(`${where}: exercise "${(e as { id: string }).id}" has unknown type`);
      }
      exById.set(e.id, ex);
      exercises.push(ex);
    }

    // Flow → sections, in the book's order.
    const introduced = new Set<string>();
    const sections: Section[] = raw.flow.map((item, i) => {
      const ctx = `flow[${i}]`;
      if ('ideas' in item) {
        const ids = item.ideas.map((w) => resolveWord(w, ctx).id);
        ids.forEach((id) => introduced.add(id));
        return { kind: 'ideas', heading: item.heading, wordIds: ids };
      }
      if ('root' in item) {
        const ids = item.words.map((w) => resolveWord(w, ctx).id);
        ids.forEach((id) => introduced.add(id));
        return { kind: 'root', rootId: resolveRoot(item.root, ctx).id, wordIds: ids };
      }
      if ('pronounce' in item) {
        return { kind: 'pronounce', heading: item.heading, wordIds: item.pronounce.map((w) => resolveWord(w, ctx).id) };
      }
      if ('exercise' in item) {
        const ex = exById.get(item.exercise);
        if (!ex) throw new Error(`${where}: ${ctx} refers to unknown exercise "${item.exercise}"`);
        return { kind: 'exercise', exerciseId: ex.id };
      }
      throw new Error(`${where}: ${ctx} is not one of ideas / root / pronounce / exercise`);
    });

    for (const w of sessionWords) {
      if (!introduced.has(w.id)) throw new Error(`${where}: "${w.word}" is never introduced in the flow (add it to an ideas/root section)`);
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
    roots.push(...sessionRoots);
    sessions.push({
      id: sid,
      number: raw.number,
      chapter: raw.chapter,
      title: raw.title,
      subtitle: raw.subtitle,
      intro: raw.intro,
      teaser: raw.teaser,
      sections,
      wordIds: sessionWords.map((w) => w.id),
      rootIds: sessionRoots.map((r) => r.id),
      exerciseIds: [...exById.values()].map((e) => e.id),
    });
  }

  // Sessions must be imported contiguously from Session 1 — the journey cannot skip.
  sessions.forEach((s, i) => {
    if (s.number !== i + 1) throw new Error(`Session ${i + 1} is missing; sessions must be imported in order without gaps`);
  });

  const bundle: ContentBundle = { book, sessions, words, roots, exercises };
  return { bundle, warnings };
}
