import { Navigate, useParams } from 'react-router-dom';
import { content } from '../content';
import { Arrow, ButtonLink, Card, Check, Eyebrow, ProgressBar } from '../components/ui';
import type { Tally } from '../engine/scoring';
import { useProgress } from '../state/progress';

export function SessionResults() {
  const n = Number(useParams().number);
  const progress = useProgress();
  const session = content.sessionByNumber(n);
  const sp = session && progress.sessions[session.id];
  if (!session || !sp?.lastResult) return <Navigate to="/learn" replace />;

  const r = sp.lastResult;
  const next = n + 1 <= content.totalSessions ? n + 1 : null;
  const nextImported = next ? !!content.sessionByNumber(next) : false;

  const rows: [string, string][] = [
    ['Words learned', `${r.wordsLearned} / ${r.totalWords}`],
    ...(r.totalRoots ? ([['Roots understood', `${r.rootsUnderstood} / ${r.totalRoots}`]] as [string, string][]) : []),
    ['Meaning accuracy', tally(r.meaning)],
    ['Practice accuracy', tally(r.practice)],
    ['Recall accuracy', tally(r.recall)],
    ['Session challenge', tally(r.challenge)],
  ];

  return (
    <div className="mx-auto max-w-xl px-4 pb-28 pt-10 sm:px-6 sm:pt-16">
      <div className="text-center">
        <span className="animate-pop mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-accent text-white shadow-lg shadow-accent/25">
          <Check className="h-7 w-7" />
        </span>
        <Eyebrow className="mt-6">
          {content.book.title} · Session {n} of {content.totalSessions}
        </Eyebrow>
        <h1 className="mt-3 font-serif text-4xl font-semibold tracking-tight sm:text-5xl">Session complete</h1>
        <p className="mt-2 text-muted">{session.title}</p>
      </div>

      <Card className="mt-10 animate-rise">
        <dl className="divide-y divide-line">
          {rows.map(([k, v]) => (
            <div key={k} className="flex items-center justify-between py-3 text-[15px]">
              <dt className="text-ink-soft">{k}</dt>
              <dd className="font-semibold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-5 border-t border-line pt-5">
          <div className="flex items-baseline justify-between">
            <p className="text-sm font-semibold">Session mastery</p>
            <p className="font-serif text-3xl font-semibold tabular-nums text-accent">{r.mastery}%</p>
          </div>
          <ProgressBar value={r.mastery / 100} className="mt-3" label="Session mastery" />
          {sp.bestMastery > r.mastery && <p className="mt-2 text-xs text-muted">Your best: {sp.bestMastery}%</p>}
        </div>
      </Card>

      {r.weakWordIds.length > 0 ? (
        <Card className="mt-4 animate-rise">
          <p className="text-sm font-semibold">Words to review</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {r.weakWordIds.map((id) => (
              <li key={id} className="rounded-lg border border-line bg-paper px-3 py-1.5 text-[14px] font-medium">
                {content.word(id).word}
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        <p className="mt-6 text-center text-sm text-good">No slips worth reviewing — a clean session.</p>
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

const tally = (t: Tally) => (t.total ? `${t.correct} / ${t.total}` : '—');
