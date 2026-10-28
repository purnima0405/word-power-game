/**
 * Parts: natural stopping points inside a long session — for display only.
 *
 * A Part is a contiguous range of the plan's existing steps. Nothing is added,
 * removed or reordered, so the saved `stepIndex` keeps its exact meaning.
 * Boundaries follow the book: each numbered ORIGINS heading, the start of the
 * book's exercises ("Using the words"), the app's recall block, the challenge.
 */
import type { AnswerRecord } from './scoring';
import { stepSeconds, type SessionPlan, type Step } from './steps';

export interface Part {
  /** 1-based for display. */
  number: number;
  title: string;
  /** Inclusive start, exclusive end — indices into plan.steps. */
  start: number;
  end: number;
  seconds: number;
}

/** Parts shorter than this merge into a neighbour… */
const MIN_SECONDS = 4 * 60;
/** …and longer than this split, so a part is a comfortable sitting. */
const MAX_SECONDS = 20 * 60;

const secondsOf = (steps: Step[], start: number, end: number) =>
  steps.slice(start, end).reduce((t, s) => t + stepSeconds(s), 0);

/** "Comprehensive Test I · III. Same or opposite?" → "Same or opposite?" */
const exerciseTitle = (source: string) => source.replace(/^.*·\s*/, '').replace(/^[IVX]+\.\s*/, '');

function boundaryTitle(step: Step, prev: Step | undefined, review: boolean): string | null {
  if (step.type === 'topic') return step.heading.replace(/^\d+\.\s*/, '');
  if (step.type === 'pronounce') return 'Using the words';
  if (step.type === 'banner' && step.key === 'banner:recall') return 'Your turn';
  if (step.type === 'banner' && step.phase === 'Challenge') return 'The challenge';
  if (review) {
    // Each part of the book's test, then the app's review rounds.
    if (step.type === 'question' && step.source && step.source !== (prev?.type === 'question' ? prev.source : undefined)) {
      return exerciseTitle(step.source);
    }
    if (step.type === 'banner') return step.title;
  }
  return null;
}

export function partsOf(plan: SessionPlan): Part[] {
  const { steps, session } = plan;
  if (!steps.length) return [];
  const review = session.kind === 'review';
  const drill = !review && session.wordIds.length === 0;

  // 1. Cut at the book's own boundaries. The intro belongs to the first part.
  const firstTitle = review ? 'The book’s test' : drill ? 'Chapter drills' : steps.some((s) => s.type === 'idea') ? 'The ideas' : 'New words';
  const raw: { title: string; start: number; fixed?: boolean }[] = [{ title: firstTitle, start: 0 }];
  let pronounceSeen = false;
  steps.forEach((s, i) => {
    if (i === 0) return;
    let t = boundaryTitle(s, steps[i - 1], review);
    if (t === 'Using the words') {
      if (pronounceSeen) t = null;
      pronounceSeen = true;
    }
    if (t) raw.push({ title: t, start: i, fixed: t === 'The challenge' });
  });
  let parts = raw.map((r, i) => ({ ...r, end: raw[i + 1]?.start ?? steps.length }));

  // 2. Merge short parts. A short opening part (just the intro) takes the next part's name;
  //    any other short part joins the one before it. The challenge always stands alone.
  const merged: typeof parts = [];
  for (const p of parts) {
    const prev = merged[merged.length - 1];
    const short = (q: typeof p) => secondsOf(steps, q.start, q.end) < MIN_SECONDS;
    if (prev && !p.fixed && short(prev) && prev.start === 0) Object.assign(prev, { end: p.end, title: p.title });
    else if (prev && !p.fixed && !prev.fixed && short(p)) prev.end = p.end;
    else merged.push({ ...p });
  }
  parts = merged;

  // 3. Split long parts into roughly equal sittings, cutting just before a new
  //    word or topic where possible so a part never ends mid-word.
  const split: typeof parts = [];
  for (const p of parts) {
    const total = secondsOf(steps, p.start, p.end);
    const pieces = Math.ceil(total / MAX_SECONDS);
    if (pieces <= 1) {
      split.push(p);
      continue;
    }
    let start = p.start;
    let acc = 0;
    let k = 1;
    for (let i = p.start; i < p.end && k < pieces; i++) {
      acc += stepSeconds(steps[i]);
      if (acc >= (total * k) / pieces) {
        let cut = i + 1;
        for (let j = cut; j > start + 1 && j > cut - 12; j--) {
          if (['word', 'idea', 'topic'].includes(steps[j].type)) {
            cut = j;
            break;
          }
        }
        split.push({ ...p, title: `${p.title} · ${k} of ${pieces}`, start, end: cut });
        start = cut;
        k++;
      }
    }
    split.push({ ...p, title: `${p.title} · ${pieces} of ${pieces}`, start, end: p.end });
  }

  return split.map((p, i) => ({
    number: i + 1,
    title: p.title,
    start: p.start,
    end: p.end,
    seconds: secondsOf(steps, p.start, p.end),
  }));
}

/** The part containing a step index. */
export function partAt(parts: Part[], index: number): Part | undefined {
  return parts.find((p) => index >= p.start && index < p.end) ?? parts[parts.length - 1];
}

/** Minutes left in the part from a step index (at least 1). */
export function minutesLeftInPart(plan: SessionPlan, part: Part, index: number) {
  const secs = plan.steps.slice(Math.max(index, part.start), part.end).reduce((t, s) => t + stepSeconds(s), 0);
  return Math.max(1, Math.round(secs / 60));
}

/** What a finished part amounts to, from the answers saved in the run. Nothing is estimated. */
export interface PartFigures {
  /** Words the part introduced, in order. */
  wordIds: string[];
  /** Questions answered in the part. */
  answered: number;
  /** Of those, answered correctly at the first attempt (as scored). */
  rightFirstTime: number;
  /** Words missed in the part — each was marked for Review when it was missed. */
  toReview: string[];
}

export function partFigures(plan: SessionPlan, part: Part, answers: Record<string, AnswerRecord>): PartFigures {
  const steps = plan.steps.slice(part.start, part.end);
  const records = steps.flatMap((s) => (s.type === 'question' && answers[s.key] ? [answers[s.key]] : []));
  return {
    wordIds: steps.flatMap((s) => (s.type === 'word' ? [s.wordId] : [])),
    answered: records.length,
    rightFirstTime: records.filter((r) => r.correct).length,
    toReview: [...new Set(records.flatMap((r) => r.missedWordIds))],
  };
}
