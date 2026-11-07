import { useEffect, useRef, useState, type ReactNode } from 'react';
import { QuestionView } from './questions';
import { Arrow, Button, ButtonLink, Eyebrow, ProgressBar } from './ui';
import type { Question } from '../engine/questions';
import { useActiveTime } from '../state/activeTime';
import { recordWordResult } from '../state/progress';

export interface DrillScore {
  correct: number;
  total: number;
  /** The clock ran out before the last question. */
  timedOut: boolean;
}

/**
 * A standalone run of questions (Review, Quick Play, root study). Never touches session progress:
 * answers update word records only, as they do inside a session.
 */
export function Drill({
  title,
  context,
  questions,
  review,
  summary,
  onRestart,
  onFinish,
  restartLabel,
  exit = { to: '/', label: 'Back to home' },
  timeLimit,
}: {
  title: string;
  /** e.g. "Only from Sessions 1–2" — always say where the questions come from. */
  context: string;
  questions: Question[];
  review?: boolean;
  /** Shown under the score once the run is over — e.g. which words Review cleared. Given the score if it asks. */
  summary?: ReactNode | ((score: DrillScore) => ReactNode);
  onRestart: () => void;
  /** Called once, when the last question is answered or the clock runs out. */
  onFinish?: (score: DrillScore) => void;
  restartLabel?: string;
  /** Where the quiet link under the score leads. */
  exit?: { to: string; label: string };
  /** Seconds for the whole run. The clock can be paused, and stops while the page is hidden. */
  timeLimit?: number;
}) {
  const [index, setIndex] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(timeLimit ?? 0);
  const [paused, setPaused] = useState(false);
  const timedOut = timeLimit !== undefined && secondsLeft <= 0;
  const done = index >= questions.length || timedOut;
  const score: DrillScore = { correct, total: questions.length, timedOut: timedOut && index < questions.length };

  useActiveTime(paused || done);

  // The clock: one tick a second while a question is showing.
  useEffect(() => {
    if (timeLimit === undefined || paused || done) return;
    const id = window.setInterval(() => setSecondsLeft((s) => s - 1), 1000);
    return () => window.clearInterval(id);
  }, [timeLimit, paused, done]);

  // Leaving the page pauses the clock; the learner resumes it deliberately.
  useEffect(() => {
    if (timeLimit === undefined) return;
    const onVisibility = () => document.visibilityState === 'hidden' && setPaused(true);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [timeLimit]);

  const reported = useRef(false);
  useEffect(() => {
    if (!done || reported.current) return;
    reported.current = true;
    onFinish?.(score);
  });

  if (done) {
    const ratio = correct / Math.max(1, questions.length);
    return (
      <div className="mx-auto max-w-2xl">
        <Eyebrow as="h1">
          {title} · {context}
        </Eyebrow>
        <p className="mt-6 font-display text-[5.5rem] leading-none tabular-nums">
          {correct}
          <span className="text-[2.75rem] text-muted"> / {questions.length}</span>
        </p>
        <p className="mt-4 font-serif text-[1.3125rem] italic text-ink-soft">
          {score.timedOut
            ? `Time ran out after ${index} of ${questions.length}.`
            : ratio === 1
              ? 'Flawless.'
              : ratio >= 0.7
                ? 'Solid work.'
                : 'Every miss is one more look — that is how it sticks.'}
        </p>
        {typeof summary === 'function' ? summary(score) : summary}
        <div className="mt-10 flex flex-col gap-3 border-t border-ink pt-7 sm:flex-row">
          <Button onClick={onRestart} className="sm:min-w-48">
            {restartLabel ?? (review ? 'Review again' : 'Play again')} <Arrow />
          </Button>
          <ButtonLink to={exit.to} variant="ghost">
            {exit.label}
          </ButtonLink>
        </div>
      </div>
    );
  }

  const q = questions[index];
  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-10">
        <div className="flex items-baseline justify-between gap-4 border-b border-ink pb-2.5">
          <Eyebrow as="h1" className="text-ink">
            {title} <span className="text-muted">· {context}</span>
          </Eyebrow>
          <span className="shrink-0 whitespace-nowrap font-mono text-[0.75rem] tabular-nums text-muted">
            {index + 1} / {questions.length}
          </span>
        </div>
        <ProgressBar value={index / questions.length} size="sm" className="mt-2.5" label={`${title} progress`} />
        {timeLimit !== undefined && (
          <div className="mt-3 flex items-center justify-between gap-4">
            {/* Announced only when it matters, not every second. */}
            <p className="font-mono text-[0.8125rem] tabular-nums text-ink-soft">
              <span className={secondsLeft <= 10 ? 'text-accent' : undefined}>{clock(secondsLeft)}</span> left
              <span className="sr-only" role="status">
                {paused ? 'Paused.' : secondsLeft === 10 ? 'Ten seconds left.' : ''}
              </span>
            </p>
            <Button variant="secondary" className="h-10 px-4 text-[0.875rem]" onClick={() => setPaused((p) => !p)}>
              {paused ? 'Resume' : 'Pause'}
            </Button>
          </div>
        )}
      </div>
      {paused ? (
        <div className="border-l-2 border-accent py-1 pl-5">
          <p className="font-serif text-[1.1875rem] italic text-ink-soft">Paused. The question is hidden until you resume.</p>
        </div>
      ) : (
        <div key={`${index}:${q.id}`} className="animate-rise">
          <QuestionView
            question={q}
            continueLabel={index === questions.length - 1 ? 'Finish' : 'Next'}
            onComplete={(r) => {
              const missed = new Set(r.missedWordIds);
              const hit = q.wordIds.filter((id) => !missed.has(id));
              if (hit.length) recordWordResult(hit, true, { review });
              if (missed.size) recordWordResult([...missed], false, { review });
              if (r.correct) setCorrect((c) => c + 1);
              setIndex((i) => i + 1);
              window.scrollTo({ top: 0 });
            }}
          />
        </div>
      )}
    </div>
  );
}

const clock = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;
