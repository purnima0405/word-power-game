import { useState } from 'react';
import { content } from '../content';
import { Drill } from '../components/Drill';
import { Arrow, Button, ButtonLink, Eyebrow } from '../components/ui';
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
    <div className="grid gap-12 lg:grid-cols-12 lg:gap-0">
      <section className="lg:col-span-7 lg:pr-14">
        <Eyebrow>
          <span className="mr-1.5 text-ink-soft">§</span>Quick Play
        </Eyebrow>
        <h1 className="mt-4 font-display text-[44px] leading-[1.02] sm:text-[60px]">Ten questions, mixed.</h1>
        {done.length ? (
          <>
            <p className="mt-5 max-w-[56ch] font-serif text-[19px] italic leading-relaxed text-ink-soft">
              Meanings, roots, families, context and recall — drawn only from sessions you have finished. You will never see a word
              you haven&rsquo;t reached.
            </p>
            <Button className="mt-10 h-[58px] w-full px-9 text-[16px] sm:w-auto" onClick={start}>
              Play <Arrow />
            </Button>
          </>
        ) : (
          <>
            <p className="mt-5 max-w-[56ch] font-serif text-[19px] italic leading-relaxed text-ink-soft">
              Quick Play draws only from sessions you&rsquo;ve completed. Finish Session 1 to open it.
            </p>
            <ButtonLink to="/session/1" className="mt-10">
              Go to Session 1 <Arrow />
            </ButtonLink>
          </>
        )}
      </section>
      <aside className="border-t border-ink pt-6 lg:col-span-4 lg:col-start-9 lg:border-l lg:border-t-0 lg:border-line lg:pl-10 lg:pt-0">
        <Eyebrow>Drawn from</Eyebrow>
        {done.length ? (
          <ul className="mt-3">
            {done.map((n) => (
              <li key={n} className="flex items-baseline gap-3 border-b border-line py-2.5">
                <span className="w-7 font-mono text-[12px] text-muted">{String(n).padStart(2, '0')}</span>
                <span className="flex-1 font-serif text-[16px]">{content.sessionByNumber(n)!.title}</span>
                <span aria-hidden>✓</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 font-serif text-[17px] italic text-muted">No sessions finished yet.</p>
        )}
      </aside>
    </div>
  );
}
