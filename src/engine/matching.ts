/**
 * Deterministic answer checking for typed responses (no AI).
 *
 * Meaning recall: the learner's answer is accepted when it contains at least one
 * alternative from every keyword group authored in the source for that word.
 *   "selfish*"    prefix match on a word
 *   "hate"        whole-word match after light stemming (hates / hated / hating)
 *   "own welfare" phrase match
 */

const SUFFIXES = ['ingly', 'edly', 'ness', 'ing', 'ed', 'ly', 'es', 's'];

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[^a-z0-9'\s-]/g, ' ')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stem(token: string): string {
  let t = token.replace(/'s$/, '').replace(/'/g, '');
  for (const suf of SUFFIXES) {
    if (t.endsWith(suf) && t.length - suf.length >= 3) {
      t = t.slice(0, -suf.length);
      break;
    }
  }
  if (t.length > 3 && t.endsWith('e')) t = t.slice(0, -1);
  return t;
}

function tokens(text: string) {
  return normalize(text).split(' ').filter(Boolean);
}

export function keywordMatches(answer: string, keyword: string): boolean {
  const toks = tokens(answer);
  const kw = keyword.trim().toLowerCase();
  const isPrefix = kw.endsWith('*');
  const kwToks = tokens(isPrefix ? kw.slice(0, -1) : kw);
  if (!kwToks.length) return false;

  // Slide over the answer looking for the keyword's token sequence.
  for (let i = 0; i + kwToks.length <= toks.length; i++) {
    let ok = true;
    for (let j = 0; j < kwToks.length; j++) {
      const a = toks[i + j];
      const k = kwToks[j];
      const last = j === kwToks.length - 1;
      if (last && isPrefix) {
        if (!a.replace(/'/g, '').startsWith(k.replace(/'/g, ''))) ok = false;
      } else if (a !== k && stem(a) !== stem(k)) {
        ok = false;
      }
      if (!ok) break;
    }
    if (ok) return true;
  }
  return false;
}

export interface MeaningResult {
  accepted: boolean;
  matchedGroups: number;
  totalGroups: number;
}

export function checkMeaning(answer: string, keywordGroups: string[][]): MeaningResult {
  const matched = keywordGroups.filter((g) => g.some((k) => keywordMatches(answer, k))).length;
  return {
    accepted: normalize(answer).length > 0 && matched === keywordGroups.length,
    matchedGroups: matched,
    totalGroups: keywordGroups.length,
  };
}

export function editDistance(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
  }
  return dp[a.length][b.length];
}

export type SpellingResult = 'correct' | 'close' | 'wrong';

/** Word recall: the book asks for correct spelling, so near-misses get a retry, not a pass. */
export function checkSpelling(typed: string, target: string): SpellingResult {
  const clean = (s: string) => normalize(s).replace(/^to /, '').replace(/ /g, '');
  const a = clean(typed);
  const b = clean(target);
  if (!a) return 'wrong';
  if (a === b) return 'correct';
  const d = editDistance(a, b);
  return d <= (b.length > 6 ? 2 : 1) ? 'close' : 'wrong';
}
