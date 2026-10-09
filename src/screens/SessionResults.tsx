import { Navigate, useParams } from 'react-router-dom';
import { content } from '../content';
import { Arrow, ButtonLink, Card, Check, Eyebrow, ProgressBar, cx } from '../components/ui';
import { masteryLevel, ratio } from '../config/mastery';
import type { SessionResult, Tally } from '../engine/scoring';
import { SKILL_LABELS, resultSkills, weakSkills } from '../engine/skills';
import { useProgress } from '../state/progress';

export function SessionResults() {
  const n = Number(useParams().number);
  const progress = useProgress();
  const session = content.sessionByNumber(n);
  const sp = session && progress.sessions[session.id];
  if (!session || !sp?.lastResult) return <Navigate to="/learn" replace />;

  const r = sp.lastResult;
  const isReview = r.kind === 'review';
  const next = n + 1 <= content.totalSessions ? n + 1 : null;
  const nextImported = next ? !!content.sessionByNumber(next) : false;

  return (
    <div className="mx-auto max-w-xl px-4 pb-28 pt-10 sm:px-6 sm:pt-16">
      <div className="text-center">
        <span className="animate-pop mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-accent text-paper shadow-lg shadow-accent/25">
          <Check className="h-7 w-7" />
        </span>
        <Eyebrow className="mt-6">
          {content.book.title} · Session {n} of {content.totalSessions}
        </Eyebrow>
        <h1 className="mt-3 font-serif text-4xl font-semibold tracking-tight sm:text-5xl">
          {isReview ? 'Comprehensive review complete' : 'Session complete'}
        </h1>
        <p className="mt-2 text-muted">{session.title}</p>
      </div>

      {isReview ? <ReviewSummary r={r} scale={session.scale} /> : <LessonSummary r={r} best={sp.bestMastery} />}

      {r.weakWordIds.length > 0 ? (
        <Card className="mt-4 animate-rise">
          <p className="text-sm font-semibold">{isReview ? 'Words worth revisiting' : 'Words to review'}</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {r.weakWordIds.slice(0, 40).map((id) => (
              <li key={id} className="rounded-lg border border-line bg-paper px-3 py-1.5 text-[14px] font-medium">
                {content.word(id).word}
              </li>
            ))}
            {r.weakWordIds.length > 40 && <li className="px-2 py-1.5 text-sm text-muted">+{r.weakWordIds.length - 40} more</li>}
          </ul>
        </Card>
      ) : (
        <p className="mt-6 text-center text-sm text-good">No slips worth reviewing — a clean {isReview ? 'review' : 'session'}.</p>
      )}

      <div className="mt-8 flex flex-col gap-3">
        {next && nextImported && (
          <ButtonLink to={`/session/${next}`} block>
            Continue to Session {next} <Arrow />
          </ButtonLink>
        )}
        {next && !nextImported && (
          <Card className="bg-paper text-center text-[15px] text-muted">
            <span className="font-semibold text-ink">Session {next} is unlocked</span> — its content hasn't been imported yet.
          </Card>
        )}
        {!next && <p className="text-center font-serif text-xl">You've finished the book.</p>}
        {r.weakWordIds.length > 0 && (
          <ButtonLink to="/review" variant="secondary" block>
            Review weak words
          </ButtonLink>
        )}
        <ButtonLink to="/" variant="ghost" block>
          Back to home
        </ButtonLink>
      </div>
    </div>
  );
}

/** One bar, one plain-language label. Details are there if wanted, not in the way. */
function LessonSummary({ r, best }: { r: SessionResult; best: number }) {
  const level = masteryLevel(r.mastery);
  const lagging = weakSkills(resultSkills(r))[0];
  const rows: [string, string][] = [
    ['Words learned', `${r.wordsLearned} / ${r.totalWords}`],
    ...(r.totalRoots ? ([['Roots understood', `${r.rootsUnderstood} / ${r.totalRoots}`]] as [string, string][]) : []),
    ['Meaning', pct(r.meaning)],
    ['Practice', pct(r.practice)],
    ['Recall', pct(r.recall)],
    ['Challenge', pct(r.challenge)],
  ];
  return (
    <Card className="mt-10 animate-rise">
      <p className="text-sm font-semibold">Session mastery</p>
      <ProgressBar value={r.mastery / 100} className="mt-3" label="Session mastery" />
      <p className="mt-3 flex items-baseline gap-2">
        <span className="font-serif text-3xl font-semibold tabular-nums">{r.mastery}%</span>
        <span className={cx('text-[15px] font-medium', levelColor(level.id))}>— {level.label}</span>
      </p>
      {lagging && (
        <p className="mt-2 text-sm text-muted">
          {SKILL_LABELS[lagging].name} needs the most work — Review will focus on it.
        </p>
      )}
      {best > r.mastery && <p className="mt-1 text-xs text-muted">Your best: {best}%</p>}
      <details className="group mt-5 border-t border-line pt-4">
        <summary className="cursor-pointer list-none text-sm font-medium text-muted transition hover:text-ink">
          <span className="inline-block transition group-open:rotate-90">›</span> Details
        </summary>
        <dl className="mt-3 divide-y divide-line">
          {rows.map(([k, v]) => (
            <div key={k} className="flex items-center justify-between py-2.5 text-[15px]">
              <dt className="text-ink-soft">{k}</dt>
              <dd className="font-semibold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      </details>
    </Card>
  );
}

function ReviewSummary({ r, scale }: { r: SessionResult; scale?: { outOf: number; bands: { min: number; text: string }[] } }) {
  const bookScore = scale && r.book?.total ? Math.round((r.book.correct / r.book.total) * scale.outOf) : null;
  const verdict = bookScore !== null ? [...scale!.bands].sort((a, b) => b.min - a.min).find((b) => bookScore >= b.min) : null;
  const rows: [string, Tally | undefined][] = [
    ['Meaning', r.meaning],
    ['Roots', r.roots],
    ['Word families', r.family],
    ['Context', r.context],
    ['Recall', r.recall],
    ['Challenge', r.challenge],
  ];
  const level = masteryLevel(r.mastery);
  return (
    <Card className="mt-10 animate-rise">
      <dl className="divide-y divide-line">
        {rows
          .filter(([, t]) => t && t.total)
          .map(([k, t]) => (
            <div key={k} className="flex items-center justify-between py-2.5 text-[15px]">
              <dt className="text-ink-soft">{k}</dt>
              <dd className="font-semibold tabular-nums">{pct(t)}</dd>
            </div>
          ))}
      </dl>
      <div className="mt-5 border-t border-line pt-5">
        <p className="text-sm font-semibold">Overall retention</p>
        <ProgressBar value={r.mastery / 100} className="mt-3" label="Overall retention" />
        <p className="mt-3 flex items-baseline gap-2">
          <span className="font-serif text-3xl font-semibold tabular-nums">{r.mastery}%</span>
          <span className={cx('text-[15px] font-medium', levelColor(level.id))}>— {level.label}</span>
        </p>
      </div>
      {verdict && (
        <div className="mt-5 rounded-xl bg-paper p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">The book's verdict</p>
          <p className="mt-1.5 font-serif text-lg leading-snug">"{verdict.text}"</p>
          <p className="mt-1 text-xs text-muted">
            Your score on the book's test: about {bookScore} out of {scale!.outOf}
          </p>
        </div>
      )}
    </Card>
  );
}

export const levelColor = (id: string) => (id === 'mastered' ? 'text-good' : id === 'learning' ? 'text-accent-strong' : 'text-bad');

const pct = (t?: Tally) => {
  const v = ratio(t);
  return v === null ? '—' : `${Math.round(v * 100)}%`;
};
