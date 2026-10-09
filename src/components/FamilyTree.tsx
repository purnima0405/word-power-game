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
  onExplore,
}: {
  root: Root;
  upto: number;
  /** Optionally restrict to these words (e.g. the vocabulary map only shows unlocked words). */
  visibleWordIds?: Set<string>;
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
      <div className="mx-auto w-fit rounded-2xl bg-ink px-6 py-4 text-center text-paper shadow-lg shadow-ink/10">
        <p className="font-serif text-3xl font-semibold uppercase tracking-wide">{root.value}</p>
        <p className="mt-0.5 text-[13px] uppercase tracking-[0.12em] text-paper/70">{root.meaning}</p>
        {root.origin && <p className="mt-1 text-[11px] text-paper/55">{root.origin}</p>}
      </div>
      <div className="mx-auto h-5 w-px bg-line-strong" />
      <ul className="relative ml-4 border-l border-line-strong sm:ml-[calc(50%-12rem)] sm:max-w-md">
        {family.map((w, i) => {
          const fromEarlier = content.session(w.sessionId)!.number < upto;
          const isOpen = open === w.id;
          return (
            <li key={w.id} className="relative pl-6 animate-rise" style={{ animationDelay: `${i * 45}ms` }}>
              <span className="absolute left-0 top-[26px] h-px w-5 bg-line-strong" aria-hidden />
              <button
                onClick={() => toggle(w)}
                aria-expanded={isOpen}
                className={cx(
                  'my-1.5 flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left transition',
                  isOpen ? 'border-accent bg-accent-soft' : 'border-line bg-card hover:border-accent/50',
                )}
              >
                <span className="font-semibold">
                  {highlight(w.word, root.value)}
                </span>
                <span className="flex items-center gap-2 text-[11px] text-muted">
                  {fromEarlier && <span className="rounded-full bg-ink/[0.05] px-2 py-0.5">Session {content.session(w.sessionId)!.number}</span>}
                  {explored.has(w.id) && !isOpen && <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-label="explored" />}
                  <span aria-hidden className={cx('transition', isOpen && 'rotate-90')}>›</span>
                </span>
              </button>
              {isOpen && (
                <div className="mb-3 rounded-xl border border-line bg-card p-4">
                  <WordDetail word={w} upto={upto} />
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
function highlight(word: string, root: string) {
  const i = word.toLowerCase().indexOf(root.toLowerCase());
  if (i < 0) return word;
  return (
    <>
      {word.slice(0, i)}
      <span className="text-accent">{word.slice(i, i + root.length)}</span>
      {word.slice(i + root.length)}
    </>
  );
}
