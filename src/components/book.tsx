/**
 * Components borrowed from the conventions of printed books and dictionaries.
 * See design/DESIGN_SYSTEM.md §2.
 */
import { content } from '../content';
import type { Part } from '../engine/parts';
import type { Progress } from '../state/progress';
import { sessionStatus } from '../state/progress';
import { cx } from './ui';

/** The red bookmark: "you are here". */
export function Ribbon({ className }: { className?: string }) {
  return (
    <svg className={cx('shrink-0 text-accent', className)} width="16" height="38" viewBox="0 0 16 38" aria-hidden>
      <path d="M0 0h16v38l-8-7-8 7z" fill="currentColor" />
    </svg>
  );
}

/** One segment per Part: done = ink, current = rubric up to the current step, ahead = faint. */
export function PartProgress({
  parts,
  index,
  className,
  label = 'Session progress',
}: {
  parts: Part[];
  index: number;
  className?: string;
  label?: string;
}) {
  const total = parts.length ? parts[parts.length - 1].end : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={index}
      className={cx('grid gap-1.5', className)}
      style={{ gridTemplateColumns: parts.map((p) => `${Math.max(1, p.end - p.start)}fr`).join(' ') }}
    >
      {parts.map((p) => {
        const done = index >= p.end;
        const now = index >= p.start && index < p.end;
        const fill = now ? ((index - p.start) / (p.end - p.start)) * 100 : done ? 100 : 0;
        return (
          <span key={p.number} className="relative h-[3px] overflow-hidden bg-line-strong/60">
            <span
              className={cx('absolute inset-y-0 left-0 transition-[width] duration-500 ease-out', now ? 'bg-accent' : 'bg-ink')}
              style={{ width: `${fill}%` }}
            />
          </span>
        );
      })}
    </div>
  );
}

/** The whole book in 47 cells: done ink, current rubric, reviews outlined. */
export function FolioStrip({ progress, current, className }: { progress: Progress; current: number; className?: string }) {
  return (
    <div className={cx('grid grid-cols-[repeat(24,minmax(0,1fr))] gap-[3px]', className)} aria-hidden>
      {content.book.outline.map((o) => {
        const st = sessionStatus(progress, o.number);
        return (
          <span
            key={o.number}
            title={`Session ${o.number}`}
            className={cx(
              'h-2.5',
              st === 'completed' ? 'bg-ink' : o.number === current ? 'bg-accent' : 'bg-line',
              o.kind === 'test' && st !== 'completed' && o.number !== current && 'bg-transparent outline outline-1 -outline-offset-1 outline-line-strong',
            )}
          />
        );
      })}
    </div>
  );
}
