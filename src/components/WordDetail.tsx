import { content, type Word } from '../content';
import { SpeakButton, cx } from './ui';

/**
 * Everything the book says about a word, set as a dictionary entry:
 * headword · respelling · part of speech · definition · [etymology] · explanation · examples.
 * `upto` limits roots to sessions already reached; `rootIds`, when given, limits them further
 * to these roots (the Word Map passes the roots the learner has reached).
 */
export function WordDetail({
  word,
  upto,
  rootIds,
  compact,
  className,
}: {
  word: Word;
  upto: number;
  rootIds?: ReadonlySet<string>;
  compact?: boolean;
  className?: string;
}) {
  const roots = word.roots
    .map((id) => content.root(id))
    .filter((r) => content.sessionNumber(r) <= upto && (!rootIds || rootIds.has(r.id)));
  const session = content.sessionOfWord(word.id);
  return (
    <div className={cx('animate-rise', className)}>
      <div className="flex flex-wrap items-center gap-x-2">
        <h3 lang="en" className="font-display text-[1.75rem] leading-tight">
          {word.word}
        </h3>
        <SpeakButton text={word.word} />
        <span className="ml-auto font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Session {session.number}</span>
      </div>
      {(word.pronunciation || word.partOfSpeech) && (
        <p className="mt-1 flex flex-wrap items-baseline gap-x-3">
          {word.pronunciation && <span className="font-mono text-[0.8125rem] text-ink-soft">{word.pronunciation}</span>}
          {word.partOfSpeech && <i className="font-serif text-[0.9375rem] text-muted">{word.partOfSpeech}</i>}
        </p>
      )}
      <p className="mt-3 font-serif text-[1.125rem] leading-relaxed text-ink">{word.definition}</p>
      {roots.length > 0 && (
        <p className="mt-2 font-serif text-[0.9375rem] text-ink-soft">
          [
          {roots.map((r, i) => (
            <span key={r.id}>
              {i > 0 && ' + '}
              <b className="font-bold text-accent">{r.value}</b> {r.meaning}
            </span>
          ))}
          ]
        </p>
      )}
      {!compact && word.explanation && <p className="mt-3 font-serif text-[1rem] leading-relaxed text-ink-soft">{word.explanation}</p>}
      {!compact &&
        word.examples.map((e) => (
          <blockquote key={e} className="mt-3 border-l-2 border-line-strong pl-3 font-serif text-[1rem] italic leading-relaxed text-ink-soft">
            {e}
          </blockquote>
        ))}
    </div>
  );
}
