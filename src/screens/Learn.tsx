import { Link } from 'react-router-dom';
import { content } from '../content';
import { FolioStrip, Ribbon } from '../components/book';
import { Arrow, Eyebrow, Lock, cx, levelColor } from '../components/ui';
import { masteryLevel } from '../config/mastery';
import { completedSessionNumbers, currentSessionNumber, sessionStatus, useProgress } from '../state/progress';

/** The whole book, in order — set as its table of contents. */
export function Learn() {
  const progress = useProgress();
  const current = currentSessionNumber(progress);
  const done = completedSessionNumbers(progress).length;

  return (
    <div>
      <Eyebrow>{content.book.author}</Eyebrow>
      <h1 className="mt-3 font-display text-[3.25rem] leading-[0.95] sm:text-[4.5rem]">Contents</h1>
      <p className="mt-3 font-serif text-[1.1875rem] italic text-ink-soft">{content.book.title}</p>
      <div className="mt-7 border-t border-ink pt-5">
        <p className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">
          {done} of {content.totalSessions} sessions read
        </p>
        <FolioStrip progress={progress} current={current} className="mt-3 max-w-[560px]" />
        {/* The key to the rows below; each mark here is the one the rows use. */}
        <ul aria-label="Key" className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-[0.8125rem] text-muted">
          <li className="flex items-center gap-2">
            <span aria-hidden className="text-ink">
              ✓
            </span>
            Finished
          </li>
          <li className="flex items-center gap-2">
            <Ribbon className="h-[14px] w-[6px]" />
            Reading now
          </li>
          <li className="flex items-center gap-2">
            <span aria-hidden className="font-mono text-accent">
              §
            </span>
            Comprehensive test
          </li>
          <li className="flex items-center gap-2">
            <Lock />
            Not yet reached
          </li>
        </ul>
        <Link to="/learn/roots" className="mt-5 inline-flex items-center gap-1.5 font-sans text-[0.875rem] font-semibold text-accent hover:underline">
          The roots you have reached <Arrow />
        </Link>
      </div>

      <div className="mt-12 space-y-12">
        {content.book.chapters.map((ch) => (
          <section key={ch.number} aria-labelledby={`ch-${ch.number}`}>
            <p className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Chapter {ch.number}</p>
            <h2 id={`ch-${ch.number}`} className="mt-1.5 font-display text-[1.75rem] leading-tight sm:text-[2rem]">
              {ch.title}
            </h2>
            <ol className="mt-4 border-t border-ink">
              {ch.sessionNumbers.map((n) => {
                const status = sessionStatus(progress, n);
                const s = content.sessionByNumber(n);
                const outline = content.book.outline[n - 1];
                const best = s ? progress.sessions[s.id]?.bestMastery : undefined;
                const inRun = s ? !!progress.runs[s.id] : false;
                const isCurrent = n === current;
                const playable = status === 'completed' || status === 'current';
                const review = outline.kind === 'test';
                const body = (
                  <>
                    <span className={cx('w-8 shrink-0 font-mono text-[0.8125rem]', isCurrent ? 'text-accent' : 'text-muted')}>
                      {String(n).padStart(2, '0')}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cx('block font-serif text-[1.125rem] leading-snug', !playable && 'text-muted', isCurrent && 'italic')}>
                        {s ? s.title : review ? 'Comprehensive Review' : `Session ${n}`}
                      </span>
                      {s?.subtitle && <span className="block font-serif text-[0.9375rem] italic leading-snug text-muted">{s.subtitle}</span>}
                      {review && s && (
                        <span className="block font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-accent">
                          <span aria-hidden>§ </span>Comprehensive Review
                        </span>
                      )}
                      {s && status !== 'completed' && s.wordIds.length > 0 && (
                        <span className="block font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">
                          {s.wordIds.length} words
                        </span>
                      )}
                      {status === 'unavailable' && <span className="block text-[0.8125rem] text-muted">Unlocked · content not imported yet</span>}
                    </span>
                    <span className="flex shrink-0 items-center gap-3">
                      {status === 'completed' && best !== undefined && (
                        <>
                          <span className="font-mono text-[0.75rem] tabular-nums text-muted">{best}%</span>
                          <span className={cx('hidden font-serif text-[0.9375rem] italic sm:inline', levelColor(masteryLevel(best).id))}>
                            {masteryLevel(best).label}
                          </span>
                          <span aria-label="completed" className="text-ink">
                            ✓
                          </span>
                        </>
                      )}
                      {isCurrent && playable && status !== 'completed' && (
                        <span className="flex items-center gap-2 font-sans text-[0.8125rem] font-semibold text-accent">
                          <Ribbon className="h-[18px] w-[8px]" />
                          {inRun ? 'Resume' : 'Begin'}
                        </span>
                      )}
                      {status === 'locked' && <Lock className="text-muted" />}
                    </span>
                  </>
                );
                const row = cx('flex items-center gap-4 border-b border-line py-3.5 pl-1 pr-2', isCurrent && 'bg-accent-soft/40');
                return (
                  <li key={n}>
                    {playable && s ? (
                      <Link to={`/session/${n}`} aria-current={isCurrent ? 'step' : undefined} className={cx(row, 'transition-colors hover:bg-ink/[0.03]')}>
                        {body}
                      </Link>
                    ) : (
                      <div className={row} aria-disabled>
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
