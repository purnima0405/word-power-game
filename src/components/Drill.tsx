import { useState, type ReactNode } from 'react';
import { QuestionView } from './questions';
import { Arrow, Button, ButtonLink, Eyebrow, ProgressBar } from './ui';
import type { Question } from '../engine/questions';
import { recordWordResult } from '../state/progress';

/** A standalone run of questions (Review, Quick Play). Never touches session progress. */
export function Drill({
  title,
  context,
  questions,
  review,
  summary,
  onRestart,
}: {
  title: string;
  /** e.g. "Only from Sessions 1–2" — always say where the questions come from. */
  context: string;
  questions: Question[];
  review?: boolean;
  /** Shown under the score once the run is over — e.g. which words Review cleared. */
  summary?: ReactNode;
  onRestart: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [correct, setCorrect] = useState(0);
  const done = index >= questions.length;

  if (done) {
    const ratio = correct / Math.max(1, questions.length);
    return (
      <div className="mx-auto max-w-2xl">
        <Eyebrow>
          {title} · {context}
        </Eyebrow>
        <p className="mt-6 font-display text-[88px] leading-none tabular-nums">
          {correct}
          <span className="text-[44px] text-muted"> / {questions.length}</span>
        </p>
        <p className="mt-4 font-serif text-[21px] italic text-ink-soft">
          {ratio === 1 ? 'Flawless.' : ratio >= 0.7 ? 'Solid work.' : 'Every miss is one more look — that is how it sticks.'}
        </p>
        {summary}
        <div className="mt-10 flex flex-col gap-3 border-t border-ink pt-7 sm:flex-row">
          <Button onClick={onRestart} className="sm:min-w-48">
            {review ? 'Review again' : 'Play again'} <Arrow />
          </Button>
          <ButtonLink to="/" variant="ghost">
            Back to home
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
          <Eyebrow className="text-ink">
            {title} <span className="text-muted">· {context}</span>
          </Eyebrow>
          <span className="font-mono text-[12px] tabular-nums text-muted">
            {index + 1} / {questions.length}
          </span>
        </div>
        <ProgressBar value={index / questions.length} size="sm" className="mt-2.5" label={`${title} progress`} />
      </div>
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
    </div>
  );
}
