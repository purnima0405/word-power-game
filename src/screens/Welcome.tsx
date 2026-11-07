import { useEffect } from 'react';
import { content, distinctWordCount } from '../content';
import { Arrow, ButtonLink, Eyebrow } from '../components/ui';
import { markWelcomeSeen } from '../state/welcome';

const STEPS = [
  {
    title: 'Read the roots',
    text: 'Each session follows the book: its ideas, its words, and the Greek and Latin roots they grow from — gamos, marriage, and then monogamy, bigamy, polygamy.',
  },
  {
    title: 'Work with the words',
    text: 'The book’s own exercises — matching, recall, true or false — marked as you answer, with the etymology that explains each word.',
  },
  {
    title: 'Keep what you learn',
    text: 'Sessions break into short parts with natural stopping points. Review brings back the words, and the skills, that need another look.',
  },
];

/** What this is and how it works. Shown once to a new learner, and from About in Settings. */
export function Welcome() {
  useEffect(markWelcomeSeen, []);
  const words = distinctWordCount(content.sessions.flatMap((s) => s.wordIds));
  const tests = content.book.outline.filter((o) => o.kind === 'test').length;
  return (
    <div className="mx-auto max-w-[56rem] text-center">
      <Eyebrow>{content.book.author}’s course · as an interactive book</Eyebrow>
      <h1 className="mt-6 font-display text-[3.5rem] leading-[0.92] sm:text-[6.5rem]">{content.book.title}</h1>
      <p className="mx-auto mt-7 max-w-[44ch] font-serif text-[1.1875rem] italic leading-relaxed text-ink-soft sm:text-[1.375rem]">
        The book’s sessions in the book’s order, with exercises that mark your answers, a review that remembers what slips, and a map of every
        word and root you have reached.
      </p>
      <hr className="mx-auto my-10 max-w-[32rem] border-t-[3px] border-double border-ink" />
      <ol className="grid gap-8 text-left sm:grid-cols-3">
        {STEPS.map((s, i) => (
          <li key={s.title}>
            <span className="font-display text-[1.75rem] text-accent">{['I.', 'II.', 'III.'][i]}</span>
            <h2 className="mt-1 font-serif text-[1.25rem]">{s.title}</h2>
            <p className="mt-2 text-[0.9375rem] leading-relaxed text-ink-soft">{s.text}</p>
          </li>
        ))}
      </ol>
      <div className="mt-12 flex flex-col justify-center gap-3 sm:flex-row">
        <ButtonLink to="/" className="h-[3.75rem] px-9 text-[1.0625rem]">
          Open the book <Arrow />
        </ButtonLink>
        <ButtonLink to="/learn" variant="secondary" className="h-[3.75rem] px-9">
          See the contents
        </ButtonLink>
      </div>
      <p className="mt-10 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">
        {content.totalSessions} sessions · {words.toLocaleString()} words · {tests} comprehensive tests
      </p>
    </div>
  );
}
