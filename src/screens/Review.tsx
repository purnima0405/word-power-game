import { useState } from 'react';
import { content } from '../content';
import { Drill } from '../components/Drill';
import { Button, ButtonLink, Card, Eyebrow } from '../components/ui';
import { meaningQuestion, type Question } from '../engine/questions';
import { createRng, newSeed, shuffle } from '../engine/rng';
import { useProgress, weakWordIds } from '../state/progress';

/** Supplementary practice. It never moves the learner forward or back in the book. */
export function Review() {
  const progress = useProgress();
  const weak = weakWordIds(progress);
  const [questions, setQuestions] = useState<Question[] | null>(null);

  if (questions) {
    return (
      <Drill
        title="Review"
        context="Words you struggled with"
        questions={questions}
        review
        onRestart={() => setQuestions(null)}
      />
    );
  }

  return (
    <div className="mx-auto max-w-xl">
      <Eyebrow>Review</Eyebrow>
      <h1 className="mt-2 font-serif text-4xl font-semibold tracking-tight">
        {weak.length ? `You struggled with ${weak.length} word${weak.length === 1 ? '' : 's'}.` : 'Nothing to review.'}
      </h1>
      <p className="mt-3 leading-relaxed text-muted">
        {weak.length
          ? 'Each word gets a meaning check and a recall. Two correct answers in a row clears it from this list. Review sits beside the book — your place in the journey stays where it is.'
          : 'Words you miss during a session land here automatically.'}
      </p>
      {weak.length > 0 && (
        <>
          <Card className="mt-8">
            <ul className="divide-y divide-line">
              {weak.map((id) => {
                const w = content.word(id);
                return (
                  <li key={id} className="flex items-baseline justify-between gap-4 py-2.5">
                    <span className="font-semibold">{w.word}</span>
                    <span className="text-xs text-muted">Session {content.sessionOfWord(id).number}</span>
                  </li>
                );
              })}
            </ul>
          </Card>
          <Button className="mt-8 w-full sm:w-auto sm:min-w-56" onClick={() => setQuestions(reviewQuestions(weak))}>
            Start review
          </Button>
        </>
      )}
      {!weak.length && (
        <ButtonLink to="/" variant="secondary" className="mt-8">
          Back to home
        </ButtonLink>
      )}
    </div>
  );
}

export function reviewQuestions(weak: string[]): Question[] {
  const rng = createRng(newSeed());
  return shuffle(weak, rng).flatMap((id) => {
    const word = content.word(id);
    // Distractors come from the word's own session, never from later ones.
    const pool = content.wordsOf(content.sessionOfWord(id));
    return [
      meaningQuestion(word, pool, rng, `review-meaning:${id}`),
      { id: `review-type:${id}`, kind: 'type-meaning', wordIds: [id], wordId: id } as Question,
    ];
  });
}
