import { useMemo, useState } from 'react';
import { content } from '../content';
import { sessionsLabel } from '../components/book';
import { Drill, type DrillScore } from '../components/Drill';
import { Arrow, Button, ButtonLink, Eyebrow, cx } from '../components/ui';
import { MODES, QUICK_PLAY_MODES, quickPlayRound, supply, type Material, type QuickPlayMode } from '../engine/quickPlay';
import { createRng, newSeed } from '../engine/rng';
import type { Question } from '../engine/questions';
import { availableRoots, completedSessionNumbers, recordActivity, recordBest, useProgress } from '../state/progress';

const MARKS: Record<QuickPlayMode, string> = { rush: '§', duel: '¶', build: '†', mixed: '‡' };

interface Round {
  /** Distinguishes a replay of the same mode, so the runner starts afresh. */
  seed: number;
  mode: QuickPlayMode;
  questions: Question[];
  timed: boolean;
  /** Set once the round ends, if it beat the mode's best. */
  newBest?: boolean;
}

/** Short rounds in four modes, drawn only from sessions the learner has finished. */
export function QuickPlay() {
  const progress = useProgress();
  const done = completedSessionNumbers(progress);
  const [round, setRound] = useState<Round | null>(null);
  // Root Rush's clock can be turned off (WCAG 2.2.1, timing adjustable).
  const [untimed, setUntimed] = useState(false);
  const context = `Only from ${sessionsLabel(done)}`;

  // Finished sessions only. Their roots come through availableRoots, like every other root list.
  const material: Material = useMemo(() => {
    const finished = new Set(completedSessionNumbers(progress).map((n) => content.sessionByNumber(n)!.id));
    return {
      words: [...finished].flatMap((id) => content.wordsOf(content.session(id)!)),
      roots: availableRoots(progress)
        .map((r) => r.root)
        .filter((r) => finished.has(r.sessionId)),
    };
  }, [progress]);
  // Whether each mode can fill a round, and how much of what it needs is there.
  const status = useMemo(
    () => Object.fromEntries(QUICK_PLAY_MODES.map((m) => [m, { open: quickPlayRound(m, material, createRng(0)).length > 0, have: supply(m, material, createRng(0)) }])),
    [material],
  );

  const start = (mode: QuickPlayMode) => {
    const seed = newSeed();
    setRound({ seed, mode, questions: quickPlayRound(mode, material, createRng(seed)), timed: mode === 'rush' && !untimed });
  };

  const finish = (r: Round, score: DrillScore) => {
    const info = MODES[r.mode];
    recordActivity({
      kind: 'play',
      title: `Quick Play · ${info.name}`,
      detail: `${score.correct} of ${score.total}${score.timedOut ? ' · time ran out' : ''}${r.mode === 'rush' && !r.timed ? ' · untimed' : ''}`,
    });
    // A best is a like-for-like score: an untimed Root Rush doesn't set one.
    const newBest = r.mode === 'rush' && !r.timed ? false : recordBest(r.mode, score.correct);
    setRound({ ...r, newBest });
  };

  if (round) {
    const info = MODES[round.mode];
    return (
      <Drill
        key={round.seed}
        title={info.name}
        context={context}
        questions={round.questions}
        timeLimit={round.timed ? info.seconds : undefined}
        onFinish={(score) => finish(round, score)}
        onRestart={() => start(round.mode)}
        exit={{ to: '/play', label: 'Back to Quick Play' }}
        summary={() =>
          round.newBest ? <p className="mt-4 font-mono text-[0.75rem] uppercase tracking-[0.08em] text-accent">A new best for {info.name}</p> : null
        }
      />
    );
  }

  return (
    <div>
      <Eyebrow>
        <span className="mr-1.5 text-ink-soft">§</span>Quick Play
      </Eyebrow>
      <h1 className="mt-4 font-display text-[2.75rem] leading-[1.02] sm:text-[3.75rem]">Short rounds.</h1>
      <p className="mt-5 max-w-[60ch] font-serif text-[1.1875rem] italic leading-relaxed text-ink-soft">
        {done.length
          ? `A minute or two each, drawn only from sessions you have finished (${sessionsLabel(done)}). You will never see a word you haven’t reached.`
          : 'Quick Play draws only from sessions you’ve finished. Finish Session 1 to open it.'}
      </p>
      {!done.length && (
        <ButtonLink to="/session/1" className="mt-8">
          Go to Session 1 <Arrow />
        </ButtonLink>
      )}

      <ul className="mt-10 grid border-t border-ink sm:grid-cols-2">
        {QUICK_PLAY_MODES.map((mode, i) => {
          const info = MODES[mode];
          const { open, have } = status[mode];
          const best = progress.bests?.[mode];
          return (
            <li key={mode} className={cx('flex flex-col border-b border-line py-7', i % 2 === 0 ? 'sm:border-r sm:pr-8' : 'sm:pl-8')}>
              <div className="flex items-baseline gap-3">
                <span aria-hidden className="font-display text-[1.75rem] text-accent">
                  {MARKS[mode]}
                </span>
                <h2 className="font-display text-[2rem] leading-none">{info.name}</h2>
              </div>
              <p className="mt-3 max-w-[46ch] font-serif text-[1.0625rem] leading-relaxed text-ink-soft">{info.description}</p>
              <p className="mt-3 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">
                {info.rounds} questions
                {info.seconds && ` · ${info.seconds} seconds`} · {best !== undefined ? `best ${best} of ${info.rounds}` : 'not played yet'}
              </p>
              {mode === 'rush' && open && (
                <label className="mt-4 flex min-h-11 cursor-pointer items-center gap-3 text-[0.875rem] text-ink-soft">
                  <input type="checkbox" checked={untimed} onChange={(e) => setUntimed(e.target.checked)} className="size-4 accent-[var(--color-accent)]" />
                  Play without the clock <span className="text-muted">(no best is kept)</span>
                </label>
              )}
              <div className="mt-auto pt-5">
                {open ? (
                  <Button variant="secondary" onClick={() => start(mode)} aria-label={`Play ${info.name}`}>
                    Play <Arrow />
                  </Button>
                ) : (
                  done.length > 0 && (
                    <p className="font-serif text-[1rem] italic text-muted">
                      Opens with {info.needs} from finished sessions — you have {have} so far.
                    </p>
                  )
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
