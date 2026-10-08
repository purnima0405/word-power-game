import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { content, distinctWordCount } from '../content';
import { Arrow, ButtonLink, Card, Eyebrow, ProgressBar } from '../components/ui';
import { planSession } from '../engine/steps';
import { SKILL_LABELS, skillProfile, weakSkills } from '../engine/skills';
import {
  completedSessionNumbers,
  currentSessionNumber,
  overallProgress,
  unlockedWordIds,
  useProgress,
  weakWordIds,
} from '../state/progress';

export function Home() {
  const progress = useProgress();
  const current = currentSessionNumber(progress);
  const session = content.sessionByNumber(current);
  const chapter = content.chapter(content.book.outline[current - 1].chapter);
  const run = session ? progress.runs[session.id] : undefined;
  const runPct = useMemo(() => {
    if (!session || !run) return 0;
    return run.stepIndex / (planSession(session, run.seed).steps.length - 1);
  }, [session, run]);
  const allDone = session && progress.sessions[session.id]?.completed;
  const weak = weakWordIds(progress).length;
  const focus = weakSkills(skillProfile(progress))[0];
  const completed = completedSessionNumbers(progress);
  const unlocked = distinctWordCount(unlockedWordIds(progress));
  const overall = overallProgress(progress);

  return (
    <div className="space-y-4">
      <header className="pb-4 pt-2">
        <Eyebrow>{content.book.author}</Eyebrow>
        <h1 className="mt-2 font-serif text-4xl font-semibold tracking-tight sm:text-5xl">{content.book.title}</h1>
        <div className="mt-5 flex items-center gap-3">
          <ProgressBar value={overall} label="Book progress" className="max-w-xs" />
          <span className="shrink-0 text-sm tabular-nums text-muted">
            {completed.length} of {content.totalSessions} sessions
          </span>
        </div>
      </header>

      {/* The one primary action: continue the book. */}
      <Card className="relative overflow-hidden border-accent/20 p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-accent-soft" aria-hidden />
        <div className="relative">
          <Eyebrow className="text-accent">{run ? 'Pick up where you left off' : 'Continue learning'}</Eyebrow>
          <p className="mt-3 font-serif text-5xl font-semibold tracking-tight">Session {current}</p>
          <p className="mt-1 text-[15px] text-ink-soft">
            {session ? session.title : chapter?.title}
            <span className="text-muted"> · Chapter {chapter?.number}</span>
          </p>
          {session && !allDone ? (
            <>
              <div className="mt-6 flex items-center gap-3">
                <ProgressBar value={runPct} label="Session progress" />
                <span className="shrink-0 text-sm tabular-nums text-muted">{Math.round(runPct * 100)}%</span>
              </div>
              <ButtonLink to={`/session/${current}`} className="mt-6 w-full sm:w-auto sm:min-w-56">
                {run ? 'Continue session' : 'Continue'} <Arrow />
              </ButtonLink>
            </>
          ) : (
            <p className="mt-5 max-w-sm text-[15px] leading-relaxed text-muted">
              {allDone
                ? `You've completed every imported session. Well done.`
                : `Session ${current} is unlocked, but its content hasn't been imported yet.`}
            </p>
          )}
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-3">
        <Tile
          to="/review"
          title="Review"
          value={weak ? `${weak} word${weak === 1 ? '' : 's'}` : focus ? SKILL_LABELS[focus].name : 'All clear'}
          body={
            weak
              ? `need practice${focus ? ` · focus: ${SKILL_LABELS[focus].name.toLowerCase()}` : ''}`
              : focus
                ? 'is your weakest skill'
                : 'No weak words right now'
          }
          action={weak || focus ? 'Review' : undefined}
        />
        <Tile
          to="/play"
          title="Quick Play"
          value="10 questions"
          body={completed.length ? `From Session${completed.length > 1 ? 's' : ''} ${rangeLabel(completed)}` : 'Unlocks after Session 1'}
          action={completed.length ? 'Play' : undefined}
        />
        <Tile to="/map" title="Vocabulary Map" value={`${unlocked} word${unlocked === 1 ? '' : 's'}`} body="unlocked so far" action="Explore" />
      </div>
    </div>
  );
}

export const rangeLabel = (nums: number[]) =>
  nums.length === 0 ? '' : nums.length === 1 ? `${nums[0]}` : `${nums[0]}–${nums[nums.length - 1]}`;

function Tile({ to, title, value, body, action }: { to: string; title: string; value: string; body: string; action?: string }) {
  return (
    <Link to={to} className="group rounded-2xl border border-line bg-card p-5 transition hover:border-ink/25 hover:shadow-sm">
      <Eyebrow>{title}</Eyebrow>
      <p className="mt-3 font-serif text-2xl font-semibold tracking-tight">{value}</p>
      <p className="text-sm text-muted">{body}</p>
      {action && (
        <p className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-accent">
          {action} <Arrow className="transition group-hover:translate-x-0.5" />
        </p>
      )}
    </Link>
  );
}
