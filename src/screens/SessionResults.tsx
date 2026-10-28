import type { ReactNode } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { content } from '../content';
import { Ribbon } from '../components/book';
import { Arrow, ButtonLink, Eyebrow, ProgressBar, cx } from '../components/ui';
import { masteryLevel, ratio } from '../config/mastery';
import type { SessionResult, Tally } from '../engine/scoring';
import { SKILL_LABELS, resultSkills, weakSkills, type Skill } from '../engine/skills';
import { completedSessionNumbers, useProgress } from '../state/progress';
import { rangeLabel } from './Home';
import { SkillBars } from './Review';

/** The close of a session: one bar, one plain word, what to look at again, and what comes next. */
export function SessionResults() {
  const n = Number(useParams().number);
  const progress = useProgress();
  const session = content.sessionByNumber(n);
  const sp = session && progress.sessions[session.id];
  if (!session || !sp?.lastResult) return <Navigate to="/learn" replace />;

  const r = sp.lastResult;
  const isReview = r.kind === 'review';
  const next = n + 1 <= content.totalSessions ? n + 1 : null;
  const nextSession = next ? content.sessionByNumber(next) : undefined;
  const level = masteryLevel(r.mastery);
  const lagging = isReview ? undefined : weakSkills(resultSkills(r))[0];
  // Missed words that are still marked for review now (Review may since have cleared some).
  const stillWeak = r.weakWordIds.filter((id) => progress.words[id]?.weak);
  const played = completedSessionNumbers(progress);
  // What comes next, in order; a step that doesn't apply is left out, and the numbering follows.
  const nextSteps: ReactNode[] = [];
  if (next && nextSession)
    nextSteps.push(
      <>
        <p className="font-serif text-[17px] text-ink-soft">
          Read on: Session {next}, <i>{nextSession.title}</i>.
        </p>
        <ButtonLink to={`/session/${next}`} className="mt-3 h-[58px] px-8 text-[16px]">
          {content.book.outline[next - 1].kind === 'test' ? `Begin the Comprehensive Review` : `Begin Session ${next}`} <Arrow />
        </ButtonLink>
      </>,
    );
  if (stillWeak.length)
    nextSteps.push(
      <>
        <p className="font-serif text-[17px] text-ink-soft">
          {stillWeak.length} {stillWeak.length === 1 ? 'word' : 'words'} from this session {stillWeak.length === 1 ? 'is' : 'are'} marked for review.
        </p>
        <ButtonLink to="/review" variant="secondary" className="mt-3">
          Review these words
        </ButtonLink>
      </>,
    );
  if (played.length)
    nextSteps.push(
      <>
        <p className="font-serif text-[17px] text-ink-soft">
          Quick Play: ten mixed questions from Session{played.length > 1 ? 's' : ''} {rangeLabel(played)}.
        </p>
        <StepLink to="/play">Play a round</StepLink>
      </>,
    );
  // Comprehensive tests and drill-only sessions (e.g. 18, 37) have no words of their own to see.
  if (session.wordIds.length)
    nextSteps.push(
      <>
        <p className="font-serif text-[17px] text-ink-soft">See this session’s words in their root families.</p>
        <StepLink to="/map">Open the Word Map</StepLink>
      </>,
    );

  return (
    <div className="grid gap-12 pb-8 lg:grid-cols-12 lg:gap-0">
      <section className="lg:col-span-7 lg:pr-14">
        <Eyebrow>
          Session {n} of {content.totalSessions} · {isReview ? 'Comprehensive review complete' : 'complete'}
        </Eyebrow>
        <div className="mt-6 flex items-start gap-4">
          <Ribbon className="mt-3 h-[34px] w-[14px] sm:h-[44px] sm:w-[18px]" />
          <div>
            <h1 className="font-display text-[72px] leading-[0.9] sm:text-[104px]">Finis.</h1>
            <p className="mt-3 font-serif text-[20px] italic text-ink-soft sm:text-[24px]">{session.title}</p>
          </div>
        </div>

        {/* The one number that matters, in plain words. */}
        <div className="mt-10 border-t-[3px] border-double border-ink pt-6 sm:ml-[38px]">
          <Eyebrow>{isReview ? 'Overall retention' : 'Session mastery'}</Eyebrow>
          <p className="mt-3 flex items-baseline gap-3">
            <span className="font-display text-[64px] leading-none">{r.mastery}</span>
            <span className="font-serif text-[20px] text-ink-soft">per cent</span>
            <span className={cx('ml-auto font-serif text-[22px] italic', levelColor(level.id))}>{level.label}</span>
          </p>
          <ProgressBar value={r.mastery / 100} className="mt-4" label={isReview ? 'Overall retention' : 'Session mastery'} />
          {lagging && (
            <p className="mt-4 font-serif text-[16px] italic text-ink-soft">
              {SKILL_LABELS[lagging].name} lagged behind — Review will lean on it.
            </p>
          )}
          {!isReview && sp.bestMastery > r.mastery && <p className="mt-2 text-[13px] text-muted">Your best: {sp.bestMastery}%</p>}
          {isReview && <BookVerdict r={r} scale={session.scale} />}
        </div>

        {/* What to look at again. */}
        <div className="mt-9 sm:ml-[38px]">
          <Eyebrow>
            <span className="mr-1.5 text-ink-soft">†</span>
            {isReview ? 'Words worth revisiting' : 'Worth another look'}
          </Eyebrow>
          {r.weakWordIds.length ? (
            <p className="mt-3 font-serif text-[19px] italic leading-relaxed">
              {r.weakWordIds
                .slice(0, 24)
                .map((id) => content.word(id).word)
                .join(' · ')}
              {r.weakWordIds.length > 24 && <span className="not-italic text-muted"> · +{r.weakWordIds.length - 24} more</span>}
            </p>
          ) : (
            <p className="mt-3 font-serif text-[19px] italic text-good">No slips worth reviewing — a clean {isReview ? 'review' : 'session'}.</p>
          )}
        </div>

        {/* What comes next, in order. */}
        <div className="mt-11 sm:ml-[38px]">
          <Eyebrow>What next</Eyebrow>
          <ol className="mt-3 border-t border-ink">
            {nextSteps.map((body, i) => (
              <li key={i} className="flex gap-4 border-b border-line py-4">
                <span className="w-6 shrink-0 pt-1 font-mono text-[12px] text-muted">{String(i + 1).padStart(2, '0')}</span>
                <div className="min-w-0">{body}</div>
              </li>
            ))}
          </ol>
          <ButtonLink to="/" variant="ghost" className="mt-5">
            Back to home
          </ButtonLink>
        </div>
        {next && !nextSession && (
          <p className="mt-6 border-l-2 border-accent pl-4 font-serif text-[17px] italic text-ink-soft sm:ml-[38px]">
            Session {next} is unlocked — its content hasn&rsquo;t been imported yet.
          </p>
        )}
        {!next && <p className="mt-8 font-serif text-[20px] italic sm:ml-[38px]">You have read the whole book.</p>}
      </section>

      {/* Margin: the details, if wanted, and what was added to the map. */}
      <aside className="border-t border-ink pt-6 lg:col-span-4 lg:col-start-9 lg:border-l lg:border-t-0 lg:border-line lg:pl-10 lg:pt-0">
        {isReview ? <ReviewBreakdown r={r} /> : <LessonBreakdown r={r} lagging={lagging} />}
        {nextSession && (
          <div className="mt-8 hidden border-t border-line pt-6 lg:block">
            <Eyebrow>Next</Eyebrow>
            <p className="mt-2 font-display text-[26px] leading-tight">Session {next}</p>
            <p className="font-serif text-[16px] italic text-ink-soft">{nextSession.title}</p>
          </div>
        )}
      </aside>
    </div>
  );
}

function StepLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="mt-2 inline-flex items-center gap-1.5 font-sans text-[14px] font-semibold text-accent hover:underline">
      {children} <Arrow />
    </Link>
  );
}

function LessonBreakdown({ r, lagging }: { r: SessionResult; lagging?: Skill }) {
  return (
    <div>
      <SkillBars profile={resultSkills(r)} focus={lagging ?? null} label="This session’s skills" />
      <Eyebrow className="mt-8">Added to your map</Eyebrow>
      <p className="mt-2 font-serif text-[19px]">
        {r.wordsLearned} words{r.totalRoots ? ` · ${r.totalRoots} roots` : ''}
      </p>
      <details className="group mt-6 border-t border-line pt-5">
        <summary className="cursor-pointer list-none font-mono text-[11px] uppercase tracking-[0.08em] text-muted transition hover:text-ink">
          <span className="mr-1 inline-block transition group-open:rotate-90">›</span> Details
        </summary>
        <dl className="mt-3">
          <Row k="Meaning" t={r.meaning} />
          <Row k="Practice" t={r.practice} />
          <Row k="Recall" t={r.recall} />
          <Row k="Challenge" t={r.challenge} />
          {r.totalRoots > 0 && <Row k="Roots" t={{ correct: r.rootsUnderstood, total: r.totalRoots }} />}
        </dl>
      </details>
    </div>
  );
}

function ReviewBreakdown({ r }: { r: SessionResult }) {
  const rows: [string, Tally | undefined][] = [
    ['Meaning', r.meaning],
    ['Roots', r.roots],
    ['Word families', r.family],
    ['Context', r.context],
    ['Recall', r.recall],
    ['Challenge', r.challenge],
  ];
  return (
    <div>
      <Eyebrow>By kind of question</Eyebrow>
      <dl className="mt-3">
        {rows
          .filter(([, t]) => t && t.total)
          .map(([k, t]) => (
            <Row key={k} k={k} t={t!} />
          ))}
      </dl>
    </div>
  );
}

function Row({ k, t }: { k: string; t: Tally }) {
  const v = ratio(t);
  return (
    <div className="flex items-baseline justify-between border-b border-line py-2.5">
      <dt className="font-serif text-[16px] text-ink-soft">{k}</dt>
      <dd className="font-mono text-[13px] tabular-nums">{v === null ? '—' : `${Math.round(v * 100)}%`}</dd>
    </div>
  );
}

/** Comprehensive reviews: the book's own scoring scale, quoted. */
function BookVerdict({ r, scale }: { r: SessionResult; scale?: { outOf: number; bands: { min: number; text: string }[] } }) {
  const bookScore = scale && r.book?.total ? Math.round((r.book.correct / r.book.total) * scale.outOf) : null;
  const verdict = bookScore !== null ? [...scale!.bands].sort((a, b) => b.min - a.min).find((b) => bookScore >= b.min) : null;
  if (!verdict) return null;
  return (
    <figure className="mt-7 border-l-2 border-ink pl-5">
      <Eyebrow>The book’s verdict</Eyebrow>
      <blockquote className="mt-2 font-serif text-[21px] italic leading-snug">“{verdict.text}”</blockquote>
      <figcaption className="mt-2 text-[13px] text-muted">
        Your score on the book’s test: about {bookScore} out of {scale!.outOf}
      </figcaption>
    </figure>
  );
}

export const levelColor = (id: string) => (id === 'mastered' ? 'text-good' : id === 'learning' ? 'text-ink-soft' : 'text-bad');
