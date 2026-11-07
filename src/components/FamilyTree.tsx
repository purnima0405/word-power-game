import { useState } from 'react';
import { content, type Root, type Word } from '../content';
import { WordDetail } from './WordDetail';
import { cx } from './ui';

/**
 * A root and the words built on it. Tapping a word opens what the book says about it.
 * Only words from sessions ≤ `upto` are shown.
 */
export function FamilyTree({
  root,
  upto,
  visibleWordIds,
  rootIds,
  onExplore,
}: {
  root: Root;
  upto: number;
  /** Optionally restrict to these words (e.g. the vocabulary map only shows unlocked words). */
  visibleWordIds?: Set<string>;
  /** Optionally restrict the roots a word's entry may name (see `WordDetail`). */
  rootIds?: ReadonlySet<string>;
  onExplore?: (count: number) => void;
}) {
  const family = content.familyOf(root.id, upto).filter((w) => !visibleWordIds || visibleWordIds.has(w.id));
  const [open, setOpen] = useState<string | null>(null);
  const [explored, setExplored] = useState<Set<string>>(new Set());

  const toggle = (w: Word) => {
    setOpen(open === w.id ? null : w.id);
    const next = new Set(explored).add(w.id);
    setExplored(next);
    onExplore?.(next.size);
  };

  return (
    <div>
      {/* The root, set like a headword. */}
      <div className="border-b border-ink pb-4">
        <p className="font-display text-[44px] leading-none">{root.value}</p>
        <p className="mt-2 font-serif text-[17px] italic text-accent">
          {root.meaning}
          {root.origin && <span className="text-muted"> · {root.origin}</span>}
        </p>
      </div>
      {/* Its family, hanging from it on a rule. */}
      <ul className="relative ml-3 border-l border-ink">
        {family.map((w, i) => {
          const fromEarlier = content.session(w.sessionId)!.number < upto;
          const isOpen = open === w.id;
          return (
            <li key={w.id} className="relative pl-6 animate-rise" style={{ animationDelay: `${i * 35}ms` }}>
              <span className="absolute left-0 top-[27px] h-px w-4 bg-ink" aria-hidden />
              <button
                onClick={() => toggle(w)}
                aria-expanded={isOpen}
                className={cx(
                  'flex w-full items-baseline justify-between gap-3 border-b border-line py-3 pr-1 text-left transition-colors',
                  isOpen ? 'bg-accent-soft/60' : 'hover:bg-ink/[0.03]',
                )}
              >
                <span className="font-serif text-[19px]">{highlightRoot(w.word, root.value)}</span>
                <span className="flex shrink-0 items-center gap-2 font-mono text-[11px] text-muted">
                  {fromEarlier && <span>S{content.session(w.sessionId)!.number}</span>}
                  {explored.has(w.id) && !isOpen && <span className="text-accent" aria-label="explored">✓</span>}
                  <span aria-hidden className={cx('transition-transform', isOpen && 'rotate-90')}>›</span>
                </span>
              </button>
              {isOpen && (
                <div className="border-b border-line bg-card px-4 py-4">
                  <WordDetail word={w} upto={upto} rootIds={rootIds} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Emphasise the root inside the word: ALTERcation. */
export function highlightRoot(word: string, root: string) {
  const r = root.replace(/^-|-$/g, '').split(/[,\s(]/)[0].toLowerCase();
  const i = r.length >= 2 ? word.toLowerCase().indexOf(r) : -1;
  if (i < 0) return word;
  return (
    <>
      {word.slice(0, i)}
      <b className="font-bold text-accent">{word.slice(i, i + r.length)}</b>
      {word.slice(i + r.length)}
    </>
  );
}
