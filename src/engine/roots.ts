/**
 * Roots outside a session: the index's search and filters, Root of the Day, the roots a family
 * combines with, and studying one family. Everything here works only on what `availableRoots`
 * returns, so nothing from a session ahead can be named.
 */
import { headword, type Root, type Word } from '../content';
import { completeFamilyQuestion, familyQuestion, meaningQuestion, oddOneOutQuestion, reverseQuestion, rootQuestion, type Question } from './questions';
import { hashString, shuffle, type Rng } from './rng';

/** A reached root with the family words the learner may see (see `availableRoots`). */
export interface AvailableRoot {
  root: Root;
  family: Word[];
}

/** A suffix is spelled with a leading hyphen (-ist, -ous): the book's own mark, not an inferred origin. */
export const isSuffix = (r: Root) => r.value.trim().startsWith('-');
/** Prefixes and suffixes (bi-, -ist) — not counted as "real" roots. */
export const isAffix = (r: Root) => /^-|-$/.test(r.value.trim());

export const ROOT_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'Greek', label: 'Greek' },
  { id: 'Latin', label: 'Latin' },
  { id: 'French', label: 'French' },
  { id: 'suffix', label: 'Suffixes' },
] as const;
export type RootFilter = (typeof ROOT_FILTERS)[number]['id'];
export const isRootFilter = (s: string | null): s is RootFilter => ROOT_FILTERS.some((f) => f.id === s);

/** The book's origins each filter takes, as written; Italian and Anglo-Saxon have none. */
const ORIGINS: Record<'Greek' | 'Latin' | 'French', string[]> = {
  Greek: ['Greek'],
  Latin: ['Latin'],
  French: ['French', 'Old French'],
};

/**
 * Origins are never inferred: a root without one is listed only under All. A suffix is listed
 * under Suffixes and also under its origin, if the book gives one (-mancy, Greek).
 */
export function matchesFilter(r: Root, filter: RootFilter) {
  if (filter === 'all') return true;
  if (filter === 'suffix') return isSuffix(r);
  return !!r.origin && ORIGINS[filter].includes(r.origin);
}

/** Case-insensitive match on the root's spelling or its meaning ("hand" finds dexter). */
export function matchesSearch(r: Root, query: string) {
  const q = query.trim().toLowerCase();
  return !q || r.value.toLowerCase().includes(q) || r.meaning.toLowerCase().includes(q);
}

export const filterRoots = (roots: AvailableRoot[], query: string, filter: RootFilter) =>
  roots.filter(({ root }) => matchesFilter(root, filter) && matchesSearch(root, query));

/** The learner's own calendar day, e.g. "2026-11-02". */
export const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The day's pick, as remembered: which root was shown on which local day. */
export interface RememberedRoot {
  day: string;
  rootId: string;
}

/**
 * Root of the Day: one reached real root (not a prefix or suffix) with a word the learner has met.
 * It stays the same for the whole local day: the pick already made today is kept, even after the
 * learner reaches more roots, as long as it is still eligible — after a progress reset it may not
 * be, and a fresh pick is made from what is reached now. Null until there is one.
 */
export function rootOfTheDay(roots: AvailableRoot[], today: Date, remembered?: RememberedRoot | null): AvailableRoot | null {
  const pool = roots.filter((r) => !isAffix(r.root) && r.family.length > 0);
  const day = localDay(today);
  const kept = remembered?.day === day ? pool.find((r) => r.root.id === remembered.rootId) : undefined;
  return kept ?? (pool.length ? pool[hashString(day) % pool.length] : null);
}

/** Other reached roots that share one of this family's words, in book order, with the words shared. */
export function combinesWith(rootId: string, family: Word[], roots: AvailableRoot[]) {
  return roots
    .filter((o) => o.root.id !== rootId)
    .map((o) => ({ other: o.root, shared: family.filter((w) => o.family.some((x) => x.id === w.id)) }))
    .filter((c) => c.shared.length > 0);
}

/** How many of a family's words a study asks about, one question each. */
export const STUDY_WORDS = 5;

/**
 * A short study of one root's family, built from the existing generators: what the root means,
 * how the family hangs together, then its words, ending on recall. `pool` is the learner's
 * reached words; answers and distractors come only from it, and wrong meanings only from
 * reached roots and the book's own distractors. Empty when the root has no word to study.
 */
export function rootStudyQuestions(rootId: string, roots: AvailableRoot[], pool: Word[], rng: Rng): Question[] {
  const entry = roots.find((r) => r.root.id === rootId);
  if (!entry?.family.length) return [];
  const { root, family } = entry;
  // A word the book lists twice (e.g. again in a later chapter) is studied once.
  const words = shuffle(
    family.filter((w, i) => family.findIndex((x) => headword(x) === headword(w)) === i),
    rng,
  ).slice(0, STUDY_WORDS);
  const structure = shuffle(
    [familyQuestion(root, family, pool, rng), oddOneOutQuestion(root, family, pool, rng), completeFamilyQuestion(root, family, pool, rng)].filter(
      (q): q is Question => q !== null,
    ),
    rng,
  ).slice(0, 2);
  const perWord = words.map((w, i) =>
    i % 2 ? reverseQuestion(w, pool, rng, `study-reverse:${w.id}`) : meaningQuestion(w, pool, rng, `study-meaning:${w.id}`),
  );
  const recalled = words[1] ?? words[0];
  return [
    rootQuestion(
      root,
      roots.map((r) => r.root),
      rng,
      `study-root:${root.id}`,
    ),
    ...structure,
    ...perWord,
    { id: `study-type:${recalled.id}`, kind: 'type-meaning', wordIds: [recalled.id], wordId: recalled.id },
  ];
}
