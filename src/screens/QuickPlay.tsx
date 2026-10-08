import { useState } from 'react';
import { content } from '../content';
import { Drill } from '../components/Drill';
import { Button, ButtonLink, Eyebrow } from '../components/ui';
import { buildChallenge, type Question } from '../engine/questions';
import { createRng, newSeed } from '../engine/rng';
import { completedSessionNumbers, useProgress } from '../state/progress';
import { rangeLabel } from './Home';

/** Ten mixed questions, only from sessions the learner has completed. */
export function QuickPlay() {
  const progress = useProgress();
  const done = completedSessionNumbers(progress);
  const [questions, setQuestions] = useState<Question[] | null>(null);
  const context = `Only from Session${done.length > 1 ? 's' : ''} ${rangeLabel(done)}`;

  const start = () => {
    const pool = done.flatMap((n) => content.wordsOf(content.sessionByNumber(n)!));
    setQuestions(buildChallenge(pool, createRng(newSeed()), 10));
  };

  if (questions) return <Drill key={questions[0]?.id} title="Quick Play" context={context} questions={questions} onRestart={start} />;

  return (
    <div className="mx-auto max-w-xl">
      <Eyebrow>Quick Play</Eyebrow>
      <h1 className="mt-2 font-serif text-4xl font-semibold tracking-tight">Quick challenge</h1>
      {done.length ? (
        <>
          <p className="mt-3 leading-relaxed text-muted">10 random questions, mixed types.</p>
          <ul className="mt-6 space-y-2 text-[15px]">
            {done.map((n) => (
              <li key={n} className="flex items-center gap-2">
                <span className="text-accent">✓</span> Session {n} · {content.sessionByNumber(n)!.title}
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-muted">You'll never see a word you haven't reached yet.</p>
          <Button className="mt-8 w-full sm:w-auto sm:min-w-56" onClick={start}>
            Play
          </Button>
        </>
      ) : (
        <>
          <p className="mt-3 leading-relaxed text-muted">
            Quick Play draws only from sessions you've completed. Finish Session 1 to unlock it.
          </p>
          <ButtonLink to="/session/1" className="mt-8">
            Go to Session 1
          </ButtonLink>
        </>
      )}
    </div>
  );
}
