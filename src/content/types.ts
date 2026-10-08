/**
 * Content model. Everything here is produced by `scripts/ingest.ts` from the
 * files in `source/` and is the only content the UI ever renders.
 * UI code must never hard-code vocabulary.
 */

export interface Book {
  title: string;
  author: string;
  chapters: Chapter[];
  /** Every session in the book, in order — imported or not. */
  outline: SessionOutline[];
}

export interface Chapter {
  number: number;
  title: string;
  sessionNumbers: number[];
}

export interface SessionOutline {
  number: number;
  chapter: number;
  /** True once the session's content has been ingested into data/. */
  imported: boolean;
  /** Comprehensive tests (e.g. Sessions 18, 38, 47) are marked so the UI can label them. */
  kind: 'lesson' | 'test';
}

/**
 * A session is an ordered list of sections, exactly as the book presents them.
 * The session player walks these in order; it never reorders them.
 */
export interface Session {
  id: string;
  number: number;
  chapter: number;
  title: string;
  subtitle?: string;
  /** Short framing shown on the intro screen (from the book). */
  intro?: string;
  /** The book's "teaser preview" prompts, if this session opens a chapter. */
  teaser?: { prompt: string; items: string[] };
  sections: Section[];
  wordIds: string[];
  rootIds: string[];
  exerciseIds: string[];
}

export type Section =
  | { kind: 'ideas'; heading?: string; wordIds: string[] }
  | { kind: 'root'; rootId: string; wordIds: string[] }
  | { kind: 'pronounce'; heading?: string; wordIds: string[] }
  | { kind: 'exercise'; exerciseId: string };

export interface Word {
  id: string;
  word: string;
  sessionId: string;
  pronunciation?: string;
  partOfSpeech?: string;
  /** Concise meaning drawn from the book. Used for questions and reveals. */
  definition: string;
  /** Longer explanation from the book, shown on discovery. */
  explanation?: string;
  /** For "ideas"-style sessions: the book's idea headline + paragraph, shown before the word. */
  idea?: { title: string; text: string };
  roots: string[];
  /** Word builder components, only where the book itself breaks the word down. */
  parts?: string[];
  relatedWords: string[];
  examples: string[];
  /**
   * Deterministic recall matching: every group must be matched by at least one
   * of its alternatives for a typed definition to be accepted.
   */
  keywords: string[][];
}

export interface Root {
  id: string;
  value: string;
  meaning: string;
  origin?: string;
  note?: string;
  sessionId: string;
  wordIds: string[];
  /** Wrong options for "what does this root mean?" — authored, never taken from future sessions. */
  distractors: string[];
}

export type Exercise = MatchExercise | YesNoExercise | RecallExercise;

interface ExerciseBase {
  id: string;
  sessionId: string;
  /** The book's own heading, e.g. "Can you work with the words?" */
  title: string;
  instructions?: string;
}

export interface MatchExercise extends ExerciseBase {
  type: 'match';
  pairs: { wordId: string; clue: string }[];
}

export interface YesNoExercise extends ExerciseBase {
  type: 'yesno';
  items: { question: string; answer: boolean; wordId: string }[];
}

export interface RecallExercise extends ExerciseBase {
  type: 'recall';
  items: { clue: string; wordId: string }[];
}

export interface ContentBundle {
  book: Book;
  sessions: Session[];
  words: Word[];
  roots: Root[];
  exercises: Exercise[];
}
