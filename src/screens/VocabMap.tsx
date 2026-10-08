import { useState } from 'react';
import { content, distinctWordCount, type Word } from '../content';
import { WordDetail } from '../components/WordDetail';
import { ButtonLink, Card, Eyebrow, Lock, cx } from '../components/ui';
import { currentSessionNumber, unlockedWordIds, useProgress } from '../state/progress';

/** Everything learned so far, grown session by session. Nothing ahead of the learner is shown. */
export function VocabMap() {
  const progress = useProgress();
  const unlocked = new Set(unlockedWordIds(progress));
  const reached = currentSessionNumber(progress);
  const [open, setOpen] = useState<Word | null>(null);

  const sessions = content.sessions.filter((s) => s.wordIds.some((id) => unlocked.has(id)));
  const lockedCount = content.sessions.flatMap((s) => s.wordIds).length - unlocked.size;
  const unlockedCount = distinctWordCount([...unlocked]);

  return (
    <div>
      <Eyebrow>Your vocabulary</Eyebrow>
      <h1 className="mt-2 font-serif text-4xl font-semibold tracking-tight">
        {unlockedCount} word{unlockedCount === 1 ? '' : 's'} unlocked
      </h1>
      <p className="mt-3 text-muted">The map grows as you move through the book.</p>

      {sessions.length === 0 && (
        <Card className="mt-8 text-center">
          <p className="text-muted">Start Session 1 and your first words will appear here.</p>
          <ButtonLink to="/session/1" className="mt-5">
            Start Session 1
          </ButtonLink>
        </Card>
      )}

      <ol className="relative mt-10 space-y-10 border-l border-line-strong pl-6 sm:pl-8">
        {sessions.map((s) => {
          const upto = Math.min(s.number, reached);
          // Roots this session introduced, plus words that sit outside any root.
          const roots = content.rootsOf(s);
          const inRoot = new Set(roots.flatMap((r) => r.wordIds));
          const loose = s.wordIds.filter((id) => !inRoot.has(id) && unlocked.has(id));
          return (
            <li key={s.id} className="relative">
              <span className="absolute -left-[31px] top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-accent bg-paper sm:-left-[39px]" aria-hidden />
              <Eyebrow>
                Session {s.number} · Chapter {s.chapter}
              </Eyebrow>
              <h2 className="mt-1 font-serif text-2xl font-semibold tracking-tight">{s.title}</h2>

              {roots.map((r) => {
                const family = content.familyOf(r.id, upto).filter((w) => unlocked.has(w.id));
                if (!family.length) return null;
                return (
                  <div key={r.id} className="mt-5">
                    <p className="text-sm">
                      <span className="font-serif text-lg font-semibold uppercase text-accent">{r.value}</span>
                      <span className="text-muted"> · {r.meaning}</span>
                    </p>
                    <ul className="ml-1 mt-2 border-l border-line pl-4">
                      {family.map((w) => (
                        <WordRow key={w.id} word={w} active={open?.id === w.id} onClick={() => setOpen(open?.id === w.id ? null : w)} tag={w.sessionId !== s.id ? `Session ${content.session(w.sessionId)!.number}` : undefined} />
                      ))}
                    </ul>
                  </div>
                );
              })}

              {loose.length > 0 && (
                <ul className="mt-4 flex flex-wrap gap-2">
                  {loose.map((id) => {
                    const w = content.word(id);
                    return (
                      <li key={id}>
                        <button
                          onClick={() => setOpen(open?.id === id ? null : w)}
                          className={cx(
                            'rounded-xl border px-3.5 py-2 text-[15px] font-medium transition',
                            open?.id === id ? 'border-accent bg-accent-soft' : 'border-line bg-card hover:border-accent/50',
                          )}
                        >
                          {w.word}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              {open && open.sessionId === s.id && !inRoot.has(open.id) && (
                <Card className="mt-4">
                  <WordDetail word={open} upto={reached} />
                </Card>
              )}
            </li>
          );
        })}
        {lockedCount > 0 && sessions.length > 0 && (
          <li className="relative flex items-center gap-2 text-sm text-muted">
            <span className="absolute -left-[31px] flex h-3.5 w-3.5 items-center justify-center rounded-full bg-line-strong sm:-left-[39px]" aria-hidden />
            <Lock /> More words appear as you reach later sessions.
          </li>
        )}
      </ol>
    </div>
  );

  function WordRow({ word, active, onClick, tag }: { word: Word; active: boolean; onClick: () => void; tag?: string }) {
    return (
      <li className="py-0.5">
        <button onClick={onClick} className={cx('flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition', active ? 'bg-accent-soft' : 'hover:bg-ink/[0.03]')}>
          <span className="font-medium">{word.word}</span>
          {tag && <span className="shrink-0 whitespace-nowrap rounded-full bg-ink/[0.05] px-2 py-0.5 text-[11px] text-muted">{tag}</span>}
          <span className="ml-auto truncate text-sm text-muted">{word.definition}</span>
        </button>
        {active && (
          <Card className="my-2">
            <WordDetail word={word} upto={reached} />
          </Card>
        )}
      </li>
    );
  }
}
