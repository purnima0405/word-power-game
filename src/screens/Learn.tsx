import { Link } from 'react-router-dom';
import { content } from '../content';
import { Check, Eyebrow, Lock, ProgressBar, cx } from '../components/ui';
import { masteryLevel } from '../config/mastery';
import { levelColor } from './SessionResults';
import { completedSessionNumbers, currentSessionNumber, overallProgress, sessionStatus, useProgress } from '../state/progress';

/** The whole book, in order. */
export function Learn() {
  const progress = useProgress();
  const current = currentSessionNumber(progress);
  const done = completedSessionNumbers(progress).length;

  return (
    <div>
      <Eyebrow>Your journey</Eyebrow>
      <h1 className="mt-2 font-serif text-4xl font-semibold tracking-tight">{content.book.title}</h1>
      <div className="mt-4 flex items-center gap-3">
        <ProgressBar value={overallProgress(progress)} label="Book progress" />
        <span className="shrink-0 text-sm tabular-nums text-muted">
          {done} / {content.totalSessions}
        </span>
      </div>

      <div className="mt-10 space-y-10">
        {content.book.chapters.map((ch) => (
          <section key={ch.number}>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Chapter {ch.number}</p>
            <h2 className="mt-1 font-serif text-xl font-semibold tracking-tight">{ch.title}</h2>
            <ol className="mt-4 overflow-hidden rounded-2xl border border-line bg-card">
              {ch.sessionNumbers.map((n) => {
                const status = sessionStatus(progress, n);
                const s = content.sessionByNumber(n);
                const outline = content.book.outline[n - 1];
                const best = s ? progress.sessions[s.id]?.bestMastery : undefined;
                const inRun = s ? !!progress.runs[s.id] : false;
                const isCurrent = n === current;
                const playable = status === 'completed' || status === 'current';
                const body = (
                  <>
                    <span
                      className={cx(
                        'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                        status === 'completed' && 'bg-accent text-paper',
                        status === 'current' && 'bg-accent-soft text-accent ring-2 ring-accent',
                        (status === 'locked' || status === 'unavailable') && 'bg-ink/[0.05] text-muted',
                      )}
                    >
                      {status === 'completed' ? <Check className="h-4 w-4" /> : status === 'locked' ? <Lock /> : n}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cx('block font-medium', !playable && 'text-muted')}>
                        Session {n}
                        {outline.kind === 'test' && <span className="ml-2 text-xs font-normal text-accent">Comprehensive Review</span>}
                      </span>
                      <span className="block truncate text-sm text-muted">
                        {s ? s.title : status === 'unavailable' ? 'Unlocked · content not imported yet' : 'Locked'}
                      </span>
                    </span>
                    {status === 'completed' && best !== undefined && (
                      <span className="text-right text-sm tabular-nums text-muted">
                        {best}%<span className={cx('ml-1.5 hidden sm:inline', levelColor(masteryLevel(best).id))}>{masteryLevel(best).label}</span>
                      </span>
                    )}
                    {isCurrent && playable && (
                      <span className="rounded-full bg-accent px-2.5 py-1 text-xs font-semibold text-paper">{inRun ? 'Resume' : 'Start'}</span>
                    )}
                  </>
                );
                return (
                  <li key={n} className="border-b border-line last:border-0">
                    {playable && s ? (
                      <Link
                        to={`/session/${n}`}
                        aria-current={isCurrent ? 'step' : undefined}
                        className={cx('flex items-center gap-4 px-4 py-3.5 transition hover:bg-paper', isCurrent && 'bg-accent-soft/40')}
                      >
                        {body}
                      </Link>
                    ) : (
                      <div className="flex items-center gap-4 px-4 py-3.5" aria-disabled>
                        {body}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
      </div>
    </div>
  );
}
