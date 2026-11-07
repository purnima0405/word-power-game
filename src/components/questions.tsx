import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { content, headword } from '../content';
import { checkMeaning, checkSpelling } from '../engine/matching';
import type { Question } from '../engine/questions';
import { shuffle } from '../engine/rng';
import type { AnswerRecord } from '../engine/scoring';
import { useSettings } from '../state/settings';
import { Arrow, Button, Check, Eyebrow, Feedback, SpeakButton, cx } from './ui';

export interface QuestionProps<Q extends Question = Question> {
  question: Q;
  onComplete: (record: AnswerRecord) => void;
  continueLabel?: string;
  /** Called once the learner has answered (before Continue) — e.g. to reveal context in the margin. */
  onReveal?: () => void;
}

const record = (q: Question, correct: boolean): AnswerRecord => ({ correct, missedWordIds: correct ? [] : q.wordIds });

/** Keys typed into a field belong to the field, never to a shortcut. */
export function isTypingTarget(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));
}

/** Letter keys for a yes/no question's two answers, only where its labels make them unambiguous. */
export function yesNoKeys(labels: [string, string] = ['Yes', 'No']): [string, string] | null {
  const [a, b] = labels.map((l) => l.toLowerCase());
  if (a === 'yes' && b === 'no') return ['y', 'n'];
  if (a === 'true' && b === 'false') return ['t', 'f'];
  return null; // e.g. Same / Opposite: no letter keys
}

/** The answer keys a question supports, as the keys hint names them; null when it has none. */
export function answerKeysLabel(q: Question): string | null {
  if (q.kind === 'choice') return `1–${q.options.length}`;
  if (q.kind === 'yesno') {
    const keys = yesNoKeys(q.labels);
    return keys ? `${keys[0].toUpperCase()} / ${keys[1].toUpperCase()}` : null;
  }
  return null;
}

export function QuestionView(props: QuestionProps) {
  const q = props.question;
  switch (q.kind) {
    case 'choice':
      return <ChoiceQuestion {...props} question={q} />;
    case 'yesno':
      return <YesNoQuestion {...props} question={q} />;
    case 'match':
      return <MatchQuestion {...props} question={q} />;
    case 'build':
      return <BuildQuestion {...props} question={q} />;
    case 'type-meaning':
      return <TypeMeaningQuestion {...props} question={q} />;
    case 'type-word':
      return <TypeWordQuestion {...props} question={q} />;
    case 'reveal':
      return <RevealQuestion {...props} question={q} />;
  }
}

type Of<K extends Question['kind']> = Extract<Question, { kind: K }>;

function ContinueBar({ onClick, label = 'Continue', children }: { onClick: () => void; label?: string; children?: ReactNode }) {
  const { keyboardHints } = useSettings();
  return (
    <div className="animate-fade mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
      <Button variant="ink" autoFocus onClick={onClick} className="sm:min-w-44">
        {label} <Arrow />
      </Button>
      {children}
      {keyboardHints === 'show' && <span className="hidden font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted lg:inline">↵ Enter</span>}
    </div>
  );
}

// ---- Multiple choice ----------------------------------------------------------

function ChoiceQuestion({ question: q, onComplete, continueLabel, onReveal }: QuestionProps<Of<'choice'>>) {
  const [picked, setPicked] = useState<string | null>(null);
  const isRight = (id: string) => id === q.answerId || !!q.alsoCorrectIds?.includes(id);
  const correct = picked !== null && isRight(picked);
  const sentence = q.variant === 'context' || q.variant === 'reverse' || q.variant === 'book' || q.variant === 'odd-one-out';

  const pick = (id: string) => {
    if (picked !== null) return;
    setPicked(id);
    onReveal?.();
  };

  // Keys 1–4 answer (desktop); Enter then continues via the focused button.
  useEffect(() => {
    if (picked !== null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return;
      const n = Number(e.key);
      if (n >= 1 && n <= q.options.length) pick(q.options[n - 1].id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [picked, q]);

  return (
    <div>
      <Eyebrow>{q.prompt}</Eyebrow>
      {q.focus && (
        <p
          lang="en"
          className={cx(
            'mt-4 text-ink',
            sentence
              ? 'font-serif text-[1.5rem] leading-snug sm:text-[1.875rem]'
              : 'font-display text-[3.25rem] leading-[1] tracking-[-0.01em] sm:text-[4.5rem]',
          )}
        >
          {q.focus}
        </p>
      )}
      {q.chips && (
        <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 font-serif text-[1.1875rem]">
          {q.chips.map((c) => (
            <span key={c} className="border-b border-ink/40">
              {c}
            </span>
          ))}
          <span className="min-w-16 border-b-2 border-dashed border-accent text-center text-accent">?</span>
        </div>
      )}
      <ul className="mt-8 border-t border-ink" aria-label="Answers">
        {q.options.map((o, i) => {
          const isAnswer = isRight(o.id);
          const isPicked = o.id === picked;
          const state = picked === null ? 'idle' : isAnswer ? 'right' : isPicked ? 'wrong' : 'dim';
          return (
            <li key={o.id}>
              <button
                disabled={picked !== null}
                onClick={() => pick(o.id)}
                aria-keyshortcuts={String(i + 1)}
                aria-label={state === 'right' ? `${o.label} — correct answer` : state === 'wrong' ? `${o.label} — your answer, incorrect` : undefined}
                className={cx(
                  'group flex min-h-14 w-full items-baseline gap-4 border-b border-line px-1 py-3.5 text-left font-serif text-[1.125rem] leading-snug transition-colors duration-150 sm:text-[1.1875rem]',
                  state === 'idle' && 'hover:bg-accent-soft/50',
                  state === 'right' && 'text-good',
                  state === 'wrong' && 'text-bad line-through decoration-[1.5px]',
                  state === 'dim' && 'text-muted',
                )}
              >
                <span
                  className={cx(
                    'w-5 shrink-0 font-mono text-[0.8125rem] no-underline',
                    state === 'idle' ? 'text-muted group-hover:text-accent' : state === 'right' ? 'text-good' : state === 'wrong' ? 'text-bad' : 'text-muted/60',
                  )}
                  aria-hidden
                >
                  {i + 1}
                </span>
                <span className="flex-1">{o.label}</span>
                {state === 'right' && <Check className="h-4 w-4 shrink-0 self-center" />}
                {state === 'wrong' && <span aria-hidden className="shrink-0 self-center text-[0.9375rem] no-underline">✕</span>}
              </button>
            </li>
          );
        })}
      </ul>
      {picked !== null && (
        <div className="mt-7">
          <Feedback correct={correct} title={q.reveal.title}>
            {revealBody(q)}
          </Feedback>
          <ContinueBar label={continueLabel} onClick={() => onComplete(record(q, correct))} />
        </div>
      )}
    </div>
  );
}

/**
 * What the feedback note says. When the correct option already shows the
 * definition, show the word's etymology instead of repeating it.
 */
function revealBody(q: Of<'choice'>): ReactNode {
  const repeatsOption = q.options.some((o) => o.label === q.reveal.body);
  const word = q.wordIds.length === 1 ? content.word(q.wordIds[0]) : undefined;
  if (repeatsOption && word?.roots.length) {
    return (
      <>
        [
        {word.roots.map((id, i) => {
          const r = content.root(id);
          return (
            <span key={id}>
              {i > 0 && ' + '}
              <b className="font-bold text-accent">{r.value}</b> {r.meaning}
            </span>
          );
        })}
        ]
      </>
    );
  }
  if (repeatsOption) return undefined;
  return q.reveal.body || undefined;
}

// ---- Yes / No (the book's "Do you understand the words?") -----------------------

function YesNoQuestion({ question: q, onComplete, continueLabel, onReveal }: QuestionProps<Of<'yesno'>>) {
  const [answer, setAnswer] = useState<boolean | null>(null);
  const correct = answer === q.answer;
  const word = q.wordIds.length ? content.word(q.wordIds[0]) : undefined;
  const [yes, no] = q.labels ?? ['Yes', 'No'];
  const keys = yesNoKeys(q.labels);
  const choose = (v: boolean) => {
    if (answer !== null) return;
    setAnswer(v);
    onReveal?.();
  };

  // Y/N or T/F answer (desktop), when the labels make the letters unambiguous.
  useEffect(() => {
    if (answer !== null || !keys) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || isTypingTarget(e.target)) return;
      const k = e.key.toLowerCase();
      if (k === keys[0]) choose(true);
      else if (k === keys[1]) choose(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [answer, keys?.[0], keys?.[1]]);

  return (
    <div>
      <Eyebrow>
        {yes} or {no.toLowerCase()}?
      </Eyebrow>
      <p className="mt-4 font-serif text-[1.625rem] leading-snug sm:text-[2rem]">{q.prompt}</p>
      <div className="mt-9 grid grid-cols-2 gap-3" role="group" aria-label="Your answer">
        {[true, false].map((v) => {
          const state = answer === null ? 'idle' : v === q.answer ? 'right' : v === answer ? 'wrong' : 'dim';
          return (
            <button
              key={String(v)}
              disabled={answer !== null}
              onClick={() => choose(v)}
              aria-keyshortcuts={keys ? (v ? keys[0] : keys[1]).toUpperCase() : undefined}
              className={cx(
                'flex h-16 items-center justify-center gap-2 rounded-[2px] border font-serif text-[1.3125rem] transition-colors duration-150',
                state === 'idle' && 'border-ink hover:bg-accent-soft/50',
                state === 'right' && 'border-good text-good',
                state === 'wrong' && 'border-bad text-bad line-through decoration-[1.5px]',
                state === 'dim' && 'border-line text-muted',
              )}
            >
              {v ? yes : no}
              {state === 'right' && <Check className="h-4 w-4" />}
            </button>
          );
        })}
      </div>
      {answer !== null && (
        <div className="mt-7">
          <Feedback correct={correct} title={word?.word}>
            The answer is <i className="text-ink">{(q.answer ? yes : no).toLowerCase()}</i>.
            {word && (
              <>
                {' '}
                {word.word} — {lower(word.definition)}.
              </>
            )}
          </Feedback>
          <ContinueBar label={continueLabel} onClick={() => onComplete(record(q, correct))} />
        </div>
      )}
    </div>
  );
}

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

// ---- Matching ---------------------------------------------------------------------

function MatchQuestion({ question: q, onComplete, continueLabel }: QuestionProps<Of<'match'>>) {
  const right = useMemo(() => shuffle(q.pairs, Math.random), [q]);
  const [matched, setMatched] = useState<Set<string>>(new Set());
  const wordOf = (key: string) => q.pairs.find((p) => p.key === key)?.wordId;
  const [left, setLeft] = useState<string | null>(null);
  const [rightSel, setRightSel] = useState<string | null>(null);
  const [wrongFlash, setWrongFlash] = useState<string[]>([]);
  const [missed, setMissed] = useState<Set<string>>(new Set());
  const done = matched.size === q.pairs.length;

  const attempt = (l: string, r: string) => {
    if (l === r) {
      setMatched((m) => new Set(m).add(l));
    } else {
      setMissed((m) => new Set(m).add(l));
      setWrongFlash([`l:${l}`, `r:${r}`]);
      setTimeout(() => setWrongFlash([]), 420);
    }
    setLeft(null);
    setRightSel(null);
  };

  const pickLeft = (id: string) => {
    if (matched.has(id)) return;
    if (rightSel) attempt(id, rightSel);
    else setLeft(left === id ? null : id);
  };
  const pickRight = (id: string) => {
    if (matched.has(id)) return;
    if (left) attempt(left, id);
    else setRightSel(rightSel === id ? null : id);
  };

  // Ruled rows; the selected row gets the red pen's margin rule.
  const row = (active: boolean, isMatched: boolean, flash: boolean) =>
    cx(
      'flex min-h-14 w-full items-center gap-2 border-b border-line py-3 pl-3 pr-2 text-left font-serif text-[1rem] leading-snug transition-colors duration-150 sm:text-[1.0625rem]',
      isMatched && 'text-good',
      !isMatched && active && 'bg-accent-soft/70 shadow-[inset_2px_0_0_var(--color-accent)]',
      !isMatched && !active && 'hover:bg-ink/[0.03]',
      flash && 'animate-shake bg-bad-soft text-bad',
    );

  return (
    <div>
      <Eyebrow>Matching</Eyebrow>
      <p className="mt-4 font-serif text-[1.5rem] leading-snug sm:text-[1.75rem]">{q.prompt}</p>
      <p className="mt-2 font-serif text-[0.9375rem] italic text-muted">Tap a word, then its meaning.</p>
      <div className="mt-7 grid grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] gap-x-4 border-t border-ink sm:gap-x-8">
        <ul aria-label="Words">
          {q.pairs.map((p) => (
            <li key={p.key}>
              <button
                onClick={() => pickLeft(p.key)}
                disabled={matched.has(p.key)}
                aria-pressed={left === p.key}
                className={cx(row(left === p.key, matched.has(p.key), wrongFlash.includes(`l:${p.key}`)), 'font-bold')}
              >
                <span className="flex-1">{p.left}</span>
                {matched.has(p.key) && <Check className="h-4 w-4 shrink-0" />}
              </button>
            </li>
          ))}
        </ul>
        <ul aria-label="Meanings">
          {right.map((p) => (
            <li key={p.key}>
              <button
                onClick={() => pickRight(p.key)}
                disabled={matched.has(p.key)}
                aria-pressed={rightSel === p.key}
                className={cx(row(rightSel === p.key, matched.has(p.key), wrongFlash.includes(`r:${p.key}`)), 'italic')}
              >
                {p.right}
              </button>
            </li>
          ))}
        </ul>
      </div>
      {done && (
        <div className="mt-7">
          <Feedback
            correct={missed.size === 0}
            label={missed.size === 0 ? 'All matched — no slips.' : `All matched · ${missed.size} slip${missed.size > 1 ? 's' : ''}.`}
          >
            {missed.size > 0 && (
              <>
                Worth another look: <i>{q.pairs.filter((p) => missed.has(p.key)).map((p) => p.left).join(', ')}</i>.
              </>
            )}
          </Feedback>
          <ContinueBar
            label={continueLabel}
            onClick={() =>
              onComplete({ correct: missed.size === 0, missedWordIds: [...missed].map(wordOf).filter((id): id is string => !!id) })
            }
          />
        </div>
      )}
    </div>
  );
}

// ---- Word builder -----------------------------------------------------------------

function BuildQuestion({ question: q, onComplete, continueLabel }: QuestionProps<Of<'build'>>) {
  const [picked, setPicked] = useState<string | null>(null);
  const answer = q.parts[q.blank];
  const correct = picked === answer;
  const word = content.word(q.wordIds[0]);
  return (
    <div>
      <Eyebrow>Word builder</Eyebrow>
      <p className="mt-4 font-serif text-[1.5rem] italic leading-snug sm:text-[1.75rem]">{q.definition}</p>
      <div className="mt-10 flex flex-wrap items-baseline gap-x-3 gap-y-2 font-display text-[2.75rem] leading-none sm:text-[3.5rem]">
        {q.parts.map((p, i) => (
          <span key={i} className="flex items-baseline gap-3">
            {i > 0 && <span className="font-serif text-[1.75rem] text-muted">+</span>}
            {i === q.blank ? (
              <span
                className={cx(
                  'inline-block min-w-24 border-b-2 px-1 text-center transition-colors',
                  picked === null && 'border-dashed border-accent text-muted/50',
                  picked !== null && correct && 'border-good text-good',
                  picked !== null && !correct && 'animate-shake border-bad text-bad line-through decoration-2',
                )}
              >
                {picked ?? '?'}
              </span>
            ) : (
              <span>{p}</span>
            )}
          </span>
        ))}
      </div>
      <div className="mt-10 grid grid-cols-2 border-t border-ink" role="group" aria-label="Word parts">
        {q.options.map((o, i) => (
          <button
            key={o}
            disabled={picked !== null}
            onClick={() => setPicked(o)}
            className={cx(
              'h-14 border-b border-line font-mono text-[1rem] transition-colors',
              i % 2 === 0 && 'border-r',
              picked === null && 'hover:bg-accent-soft/50',
              picked !== null && o === answer && 'text-good',
              picked !== null && o !== answer && 'text-muted',
            )}
          >
            {o}
          </button>
        ))}
      </div>
      {picked !== null && (
        <div className="mt-7">
          <Feedback correct={correct} title={`${q.parts.join(' + ')} = ${headword(word)}`}>
            {word.definition}
          </Feedback>
          <ContinueBar label={continueLabel} onClick={() => onComplete(record(q, correct))} />
        </div>
      )}
    </div>
  );
}

// ---- Active recall: explain the meaning ---------------------------------------------

function TypeMeaningQuestion({ question: q, onComplete, continueLabel }: QuestionProps<Of<'type-meaning'>>) {
  const word = content.word(q.wordId);
  const [text, setText] = useState('');
  const [result, setResult] = useState<'accepted' | 'rejected' | 'skipped' | null>(null);

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!text.trim()) return;
    setResult(checkMeaning(text, word.keywords).accepted ? 'accepted' : 'rejected');
  };

  return (
    <div>
      <Eyebrow>Your turn · what does this mean?</Eyebrow>
      <div className="mt-4 flex items-center gap-2">
        <p lang="en" className="font-display text-[3rem] leading-none sm:text-[4rem]">
          {word.word}
        </p>
        <SpeakButton text={word.word} />
      </div>
      {word.pronunciation && <p className="mt-3 font-mono text-[0.875rem] text-ink-soft">{word.pronunciation}</p>}
      <form onSubmit={submit} className="mt-8">
        <label htmlFor={`a-${q.id}`} className="sr-only">
          Your answer
        </label>
        <textarea
          id={`a-${q.id}`}
          value={text}
          autoFocus
          disabled={result !== null}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) submit(e);
          }}
          rows={3}
          placeholder="In your own words…"
          className="w-full resize-none rounded-[2px] border border-line-strong bg-card px-4 py-3.5 font-serif text-[1.125rem] leading-relaxed outline-none transition placeholder:italic placeholder:text-muted/70 focus:border-ink disabled:bg-transparent"
        />
        {result === null && (
          <>
            <p className="mt-2 font-serif text-[0.875rem] italic text-muted">The book’s exact wording isn’t required.</p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Button type="submit" variant="ink" disabled={!text.trim()} className="sm:min-w-44">
                Check
              </Button>
              <Button type="button" variant="ghost" onClick={() => setResult('skipped')}>
                I don't remember
              </Button>
            </div>
          </>
        )}
      </form>
      {result !== null && (
        <div className="mt-6">
          <Feedback
            correct={result === 'accepted'}
            label={result === 'accepted' ? 'Yes — that captures it.' : result === 'skipped' ? 'Here it is.' : 'Compare with the book.'}
            title={word.word}
          >
            {word.definition}
          </Feedback>
          <ContinueBar label={continueLabel} onClick={() => onComplete(record(q, result === 'accepted'))}>
            {result === 'rejected' && (
              <Button variant="secondary" onClick={() => onComplete(record(q, true))}>
                I meant the same thing
              </Button>
            )}
          </ContinueBar>
        </div>
      )}
    </div>
  );
}

// ---- The book's recall: produce (and spell) the word -----------------------------------

function TypeWordQuestion({ question: q, onComplete, continueLabel }: QuestionProps<Of<'type-word'>>) {
  const word = q.wordId ? content.word(q.wordId) : undefined;
  const target = q.answers[0];
  const [text, setText] = useState('');
  const [tries, setTries] = useState(0);
  const [state, setState] = useState<'idle' | 'close' | 'correct' | 'wrong'>('idle');
  const finished = state === 'correct' || state === 'wrong';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || finished) return;
    const results = q.answers.map((ans) => checkSpelling(text, ans));
    const r = results.includes('correct') ? 'correct' : results.includes('close') ? 'close' : 'wrong';
    const n = tries + 1;
    setTries(n);
    if (r === 'correct') setState('correct');
    else if (r === 'close' && n === 1) setState('close');
    else setState('wrong');
  };

  return (
    <div>
      <Eyebrow>Recall the word</Eyebrow>
      <p className="mt-4 font-serif text-[1.625rem] italic leading-snug sm:text-[2rem]">{q.clue}</p>
      <form onSubmit={submit} className="mt-9">
        <label htmlFor={`w-${q.id}`} className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">
          Starts with <b className="font-semibold text-accent">{target[0].toUpperCase()}</b> · {target.replace(/\s/g, '').length} letters
        </label>
        <input
          id={`w-${q.id}`}
          value={text}
          autoFocus
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          disabled={finished}
          onChange={(e) => {
            setText(e.target.value);
            if (state === 'close') setState('idle');
          }}
          placeholder={`${target[0]}${'_'.repeat(Math.max(3, target.length - 1))}`}
          className="mt-3 w-full border-b-2 border-ink bg-transparent pb-2 font-display text-[2.5rem] leading-tight outline-none transition placeholder:text-muted/30 focus:border-accent disabled:text-ink-soft"
        />
        {state === 'close' && <p className="animate-rise mt-3 font-serif text-[1rem] italic text-bad">Almost — check your spelling.</p>}
        {!finished && (
          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Button type="submit" variant="ink" disabled={!text.trim()} className="sm:min-w-44">
              Check
            </Button>
            <Button type="button" variant="ghost" onClick={() => setState('wrong')}>
              Show the word
            </Button>
          </div>
        )}
      </form>
      {finished && (
        <div className="mt-7">
          <Feedback
            correct={state === 'correct'}
            title={q.answers.join(' · or ')}
            label={state === 'correct' && tries > 1 ? 'Right, on the second try.' : undefined}
          >
            {word?.pronunciation && <span className="mr-2 font-mono text-[0.875rem] text-muted">{word.pronunciation}</span>}
            {word?.definition}
          </Feedback>
          <ContinueBar label={continueLabel} onClick={() => onComplete(record(q, state === 'correct' && tries === 1))} />
        </div>
      )}
    </div>
  );
}

// ---- Teaser: think, reveal, self-assess ------------------------------------------------

function RevealQuestion({ question: q, onComplete, continueLabel }: QuestionProps<Of<'reveal'>>) {
  const [shown, setShown] = useState(false);
  return (
    <div>
      <Eyebrow>{q.prompt}</Eyebrow>
      <p lang="en" className="mt-5 font-display text-[3rem] leading-none sm:text-[4rem]">
        {q.term}
      </p>
      <p className="mt-5 font-serif text-[1.0625rem] italic leading-relaxed text-muted">
        Work it out from the roots you know, then check the book’s answer.
      </p>
      {!shown ? (
        <Button variant="ink" className="mt-9 w-full sm:w-auto sm:min-w-52" onClick={() => setShown(true)}>
          Show the book's answer
        </Button>
      ) : (
        <div className="animate-rise mt-8">
          <div className="border-l-2 border-ink py-1 pl-5 font-serif text-[1.0625rem] leading-[1.7] text-ink-soft">{q.answer}</div>
          <p className="mt-8 font-serif text-[1.125rem]">Did you work it out?</p>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <Button variant="secondary" onClick={() => onComplete({ correct: false, missedWordIds: [] })}>
              Not quite
            </Button>
            <Button variant="ink" onClick={() => onComplete({ correct: true, missedWordIds: [] })}>
              {continueLabel === 'Finish' ? 'Yes — finish' : 'Yes, I had it'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
