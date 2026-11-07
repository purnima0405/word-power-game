import bookJson from '../../data/book.json';
import sessionsJson from '../../data/sessions.json';
import wordsJson from '../../data/words.json';
import rootsJson from '../../data/roots.json';
import exercisesJson from '../../data/exercises.json';
import type { Book, ContentBundle, Exercise, Root, Session, Word } from './types';

export type * from './types';

/** Read-only view over an ingested content bundle with fast lookups. */
export class Content {
  readonly book: Book;
  readonly sessions: Session[];
  private wordMap: Map<string, Word>;
  private rootMap: Map<string, Root>;
  private exerciseMap: Map<string, Exercise>;
  private sessionMap: Map<string, Session>;

  constructor(bundle: ContentBundle) {
    this.book = bundle.book;
    this.sessions = [...bundle.sessions].sort((a, b) => a.number - b.number);
    this.wordMap = new Map(bundle.words.map((w) => [w.id, w]));
    this.rootMap = new Map(bundle.roots.map((r) => [r.id, r]));
    this.exerciseMap = new Map(bundle.exercises.map((e) => [e.id, e]));
    this.sessionMap = new Map(this.sessions.map((s) => [s.id, s]));
  }

  get totalSessions() {
    return this.book.outline.length;
  }

  word(id: string) {
    const w = this.wordMap.get(id);
    if (!w) throw new Error(`Unknown word ${id}`);
    return w;
  }
  /** Every root, in book order. */
  roots() {
    return [...this.rootMap.values()];
  }
  root(id: string) {
    const r = this.rootMap.get(id);
    if (!r) throw new Error(`Unknown root ${id}`);
    return r;
  }
  exercise(id: string) {
    const e = this.exerciseMap.get(id);
    if (!e) throw new Error(`Unknown exercise ${id}`);
    return e;
  }
  session(id: string) {
    return this.sessionMap.get(id);
  }
  sessionByNumber(n: number) {
    return this.sessions.find((s) => s.number === n);
  }
  /** The number of the session a word or root is taught in. */
  sessionNumber(item: { sessionId: string }) {
    return this.sessionMap.get(item.sessionId)!.number;
  }
  sessionOfWord(wordId: string) {
    return this.sessionMap.get(this.word(wordId).sessionId)!;
  }
  chapter(n: number) {
    return this.book.chapters.find((c) => c.number === n);
  }
  wordsOf(session: Session) {
    return session.wordIds.map((id) => this.word(id));
  }
  rootsOf(session: Session) {
    return session.rootIds.map((id) => this.root(id));
  }
  /** Roots from this session *or earlier* that the session's words are built on. */
  rootsUsedBy(session: Session) {
    const ids = new Set<string>();
    for (const w of this.wordsOf(session)) w.roots.forEach((r) => ids.add(r));
    session.rootIds.forEach((r) => ids.add(r));
    return [...ids].map((id) => this.root(id));
  }
  /** Family members of a root limited to sessions up to and including `uptoNumber`. */
  familyOf(rootId: string, uptoNumber: number) {
    return this.root(rootId)
      .wordIds.map((id) => this.word(id))
      .filter((w) => this.sessionNumber(w) <= uptoNumber);
  }
  /** All words from sessions numbered ≤ n, in book order. */
  wordsThrough(n: number) {
    return this.sessions.filter((s) => s.number <= n).flatMap((s) => this.wordsOf(s));
  }
}

export const content = new Content({
  book: bookJson as Book,
  sessions: sessionsJson as Session[],
  words: wordsJson as Word[],
  roots: rootsJson as Root[],
  exercises: exercisesJson as Exercise[],
});

/** Distinct vocabulary: a word the book re-lists later counts once. */
export const distinctWordCount = (ids: string[], c: Content = content) =>
  new Set(ids.map((id) => c.word(id).revisitOf ?? id)).size;

/** "to alter" → "alter"; used wherever we compare typed words. */
export const headword = (w: Word) => w.word.replace(/^to\s+/i, '');
