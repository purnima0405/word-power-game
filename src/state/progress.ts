/**
 * Learner progress, persisted in localStorage. Progress is only ever added to —
 * replaying a session keeps the best mastery and never re-locks anything.
 */
import { useSyncExternalStore } from 'react';
import { content, type Content, type Root, type Word } from '../content';
import { masteryLevel } from '../config/mastery';
import { localDay } from '../engine/calendar';
import type { QuickPlayMode } from '../engine/quickPlay';
import type { AnswerRecord, SessionResult } from '../engine/scoring';

export const STORAGE_KEY = 'wpme.progress.v1';

export interface WordProgress {
  seen: boolean;
  correct: number;
  wrong: number;
  /** Consecutive correct answers since the last miss. */
  streak: number;
  weak: boolean;
}

export interface SessionProgress {
  completed: boolean;
  bestMastery: number;
  lastResult?: SessionResult;
  completedAt?: string;
  plays: number;
}

/** An in-flight play-through, so a session can be resumed after closing the tab. */
export interface RunState {
  sessionId: string;
  seed: number;
  stepIndex: number;
  answers: Record<string, AnswerRecord>;
  startedAt: string;
}

/** A finished piece of learning, listed on My Progress. */
export interface ActivityEntry {
  /** ISO time it finished. */
  at: string;
  kind: 'session' | 'part' | 'review' | 'play';
  title: string;
  detail: string;
}

/**
 * Saved progress. Fields added after the first release are optional, so progress saved by an
 * older version still loads as it is; `version` changes only with a migration.
 */
export interface Progress {
  version: 1;
  sessions: Record<string, SessionProgress>;
  words: Record<string, WordProgress>;
  /** In-flight play-throughs, one per session. */
  runs: Record<string, RunState>;
  /** Most recent last; capped at HISTORY_LIMIT. */
  history?: ActivityEntry[];
  /** Seconds of active learning per local day ("2026-11-07"); the last ACTIVE_DAYS_KEPT days. */
  activeSeconds?: Record<string, number>;
  /** Best score (answers right) per Quick Play mode. */
  bests?: Partial<Record<QuickPlayMode, number>>;
}

/** Enough for months of daily use, and small enough to keep saving cheap. */
export const HISTORY_LIMIT = 200;
export const ACTIVE_DAYS_KEPT = 60;

const empty = (): Progress => ({ version: 1, sessions: {}, words: {}, runs: {} });

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Set when saved progress couldn't be read or copied aside: it must not be saved over. */
let keepStoredProgress = false;

function parse(raw: string): Progress | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || (parsed as Progress).version !== 1) return null;
    const p: Progress = { ...empty(), ...(parsed as Progress) };
    // The newer, optional fields are display-only: a damaged one is dropped rather than
    // costing the learner the progress around it.
    if (p.history !== undefined && !Array.isArray(p.history)) delete p.history;
    if (p.activeSeconds !== undefined && !isRecord(p.activeSeconds)) delete p.activeSeconds;
    if (p.bests !== undefined && !isRecord(p.bests)) delete p.bests;
    return p;
  } catch {
    return null;
  }
}

function load(): Progress {
  let raw: string | null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    return empty(); // storage unavailable (private mode)
  }
  if (!raw) return empty();
  const parsed = parse(raw);
  if (parsed) return parsed;

  // Corrupt, or written by another version. Start afresh, but keep the original:
  // the first save would otherwise overwrite the learner's only copy.
  const backupKey = `${STORAGE_KEY}.unreadable-${Date.now()}`;
  try {
    localStorage.setItem(backupKey, raw);
    console.warn(`Saved progress could not be read; the original was kept under "${backupKey}".`);
  } catch {
    keepStoredProgress = true;
    console.warn('Saved progress could not be read or copied; it is left untouched and new progress will not be saved.');
  }
  return empty();
}

let state: Progress = load();
const listeners = new Set<() => void>();

function commit(next: Progress) {
  state = next;
  if (!keepStoredProgress) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* storage unavailable (private mode) — progress lives for this tab only */
    }
  }
  listeners.forEach((l) => l());
}

export const progressStore = {
  get: () => state,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  /** Test helper. */
  reset(next: Progress = empty()) {
    commit(next);
  },
};

export function useProgress() {
  return useSyncExternalStore(progressStore.subscribe, progressStore.get, progressStore.get);
}

const wordOr = (p: Progress, id: string): WordProgress =>
  p.words[id] ?? { seen: false, correct: 0, wrong: 0, streak: 0, weak: false };

// ---- mutations ---------------------------------------------------------------

export function markSeen(wordIds: string[]) {
  const words = { ...state.words };
  let changed = false;
  for (const id of wordIds) {
    const w = wordOr(state, id);
    if (!w.seen) {
      words[id] = { ...w, seen: true };
      changed = true;
    }
  }
  if (changed) commit({ ...state, words });
}

/** Record an answer about words. Review mode clears weakness after two correct in a row. */
export function recordWordResult(wordIds: string[], correct: boolean, opts: { review?: boolean } = {}) {
  const words = { ...state.words };
  for (const id of wordIds) {
    const w = wordOr(state, id);
    // While a word is weak, only Review answers count toward clearing it.
    const streak = !correct ? 0 : w.weak && !opts.review ? w.streak : w.streak + 1;
    words[id] = {
      ...w,
      seen: true,
      correct: w.correct + (correct ? 1 : 0),
      wrong: w.wrong + (correct ? 0 : 1),
      streak,
      weak: !correct ? true : opts.review && streak >= 2 ? false : w.weak,
    };
  }
  commit({ ...state, words });
}

export function startRun(sessionId: string, seed: number): RunState {
  const run = { sessionId, seed, stepIndex: 0, answers: {}, startedAt: new Date().toISOString() };
  commit({ ...state, runs: { ...state.runs, [sessionId]: run } });
  return run;
}

export function updateRun(sessionId: string, patch: Partial<Pick<RunState, 'stepIndex' | 'answers'>>) {
  const run = state.runs[sessionId];
  if (!run) return;
  commit({ ...state, runs: { ...state.runs, [sessionId]: { ...run, ...patch } } });
}

/** Adds an entry to the history, dropping the oldest beyond HISTORY_LIMIT. */
const withActivity = (p: Progress, entry: Omit<ActivityEntry, 'at'>, now: Date): Progress => ({
  ...p,
  history: [...(p.history ?? []), { ...entry, at: now.toISOString() }].slice(-HISTORY_LIMIT),
});

export function recordActivity(entry: Omit<ActivityEntry, 'at'>, now = new Date()) {
  commit(withActivity(state, entry, now));
}

/** Credits active learning time to the local day of `now`, keeping the last ACTIVE_DAYS_KEPT days. */
export function addActiveTime(seconds: number, now = new Date()) {
  if (!(seconds > 0)) return;
  const day = localDay(now);
  const all = { ...state.activeSeconds, [day]: (state.activeSeconds?.[day] ?? 0) + seconds };
  // Day keys sort as dates ("2026-11-07").
  const kept = Object.keys(all).sort().slice(-ACTIVE_DAYS_KEPT);
  commit({ ...state, activeSeconds: Object.fromEntries(kept.map((d) => [d, all[d]])) });
}

/** Keeps a Quick Play score if it beats the mode's best. Returns whether it did. */
export function recordBest(mode: QuickPlayMode, correct: number): boolean {
  const best = state.bests?.[mode];
  if (best !== undefined && best >= correct) return false;
  commit({ ...state, bests: { ...state.bests, [mode]: correct } });
  return true;
}

export function completeSession(sessionId: string, result: SessionResult, now = new Date()) {
  const prev = state.sessions[sessionId];
  const { [sessionId]: _finished, ...runs } = state.runs;
  const session = content.session(sessionId);
  const finished = withActivity(
    state,
    {
      kind: 'session',
      title: `Session ${session?.number ?? '?'} completed`,
      detail: `${session?.title ?? sessionId} · ${result.mastery}% · ${masteryLevel(result.mastery).label}`,
    },
    now,
  );
  commit({
    ...finished,
    runs,
    sessions: {
      ...state.sessions,
      [sessionId]: {
        completed: true,
        bestMastery: Math.max(prev?.bestMastery ?? 0, result.mastery),
        lastResult: result,
        completedAt: now.toISOString(),
        plays: (prev?.plays ?? 0) + 1,
      },
    },
  });
}

// ---- derived journey state ------------------------------------------------------

export type SessionStatus = 'completed' | 'current' | 'locked' | 'unavailable';

/** Session N unlocks when Session N−1 is complete. Unimported sessions are never playable. */
export function sessionStatus(p: Progress, number: number, c: Content = content): SessionStatus {
  const s = c.sessionByNumber(number);
  if (s && p.sessions[s.id]?.completed) return 'completed';
  const prev = number === 1 ? null : c.sessionByNumber(number - 1);
  const prevDone = number === 1 || (prev ? !!p.sessions[prev.id]?.completed : false);
  if (!prevDone) return 'locked';
  return s ? 'current' : 'unavailable';
}

/** The session the learner should do next, or null if every imported session is complete. */
export function currentSessionNumber(p: Progress, c: Content = content): number {
  for (const o of c.book.outline) {
    const st = sessionStatus(p, o.number, c);
    if (st === 'current' || st === 'unavailable') return o.number;
  }
  return c.book.outline.length;
}

export function completedSessionNumbers(p: Progress, c: Content = content) {
  return c.sessions.filter((s) => p.sessions[s.id]?.completed).map((s) => s.number);
}

/** Words the learner may see outside a session: completed sessions + words already discovered. */
export function unlockedWordIds(p: Progress, c: Content = content) {
  const done = new Set(completedSessionNumbers(p, c));
  return c.sessions.flatMap((s) => (done.has(s.number) ? s.wordIds : s.wordIds.filter((id) => p.words[id]?.seen)));
}

/**
 * Roots the learner has reached, in book order, each with the family words they may see.
 * The Word Map's rule: a root's teaching session counts once it is complete, or once one of
 * that session's own words has been met (so a session in progress counts). A reached root
 * may have no visible words yet; its family is only ever `root.wordIds ∩ unlockedWordIds`,
 * so nothing from a session ahead is named. Roots are told apart by id, never by spelling.
 */
export function availableRoots(p: Progress, c: Content = content): { root: Root; family: Word[] }[] {
  const unlocked = new Set(unlockedWordIds(p, c));
  const reached = currentSessionNumber(p, c);
  return c.sessions
    .filter((s) => s.number < reached || s.wordIds.some((id) => unlocked.has(id)))
    .flatMap((s) => c.rootsOf(s))
    .map((root) => ({ root, family: root.wordIds.filter((id) => unlocked.has(id)).map((id) => c.word(id)) }));
}

export function weakWordIds(p: Progress, c: Content = content) {
  const unlocked = new Set(unlockedWordIds(p, c));
  return c.sessions.flatMap((s) => s.wordIds).filter((id) => unlocked.has(id) && p.words[id]?.weak);
}
