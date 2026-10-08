import { content, type Word } from '../content';
import { SpeakButton, cx } from './ui';

/** Everything the book says about a word. `upto` limits roots to sessions already reached. */
export function WordDetail({ word, upto, compact, className }: { word: Word; upto: number; compact?: boolean; className?: string }) {
  const roots = word.roots.map((id) => content.root(id)).filter((r) => content.session(r.sessionId)!.number <= upto);
  const session = content.sessionOfWord(word.id);
  return (
    <div className={cx('animate-rise', className)}>
      <div className="flex flex-wrap items-center gap-x-2">
        <h3 className="font-serif text-2xl font-semibold tracking-tight">{word.word}</h3>
        <SpeakButton text={word.word} />
        <span className="ml-auto rounded-full bg-ink/[0.05] px-2.5 py-0.5 text-[11px] font-medium text-muted">Session {session.number}</span>
      </div>
      {(word.pronunciation || word.partOfSpeech) && (
        <p className="text-sm text-muted">
          {word.pronunciation}
          {word.pronunciation && word.partOfSpeech && ' · '}
          {word.partOfSpeech && <em>{word.partOfSpeech}</em>}
        </p>
      )}
      <p className="mt-3 text-[16px] font-medium leading-relaxed text-ink">{word.definition}</p>
      {roots.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {roots.map((r) => (
            <span key={r.id} className="rounded-lg bg-accent-soft px-2.5 py-1 text-[13px] text-accent-strong">
              <strong className="font-semibold">{r.value}</strong> · {r.meaning}
            </span>
          ))}
        </div>
      )}
      {!compact && word.explanation && <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">{word.explanation}</p>}
      {!compact &&
        word.examples.map((e) => (
          <blockquote key={e} className="mt-3 border-l-2 border-accent/30 pl-3 font-serif text-[16px] italic leading-relaxed text-ink-soft">
            {e}
          </blockquote>
        ))}
    </div>
  );
}
