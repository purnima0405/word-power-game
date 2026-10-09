import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { content, headword } from '../content';
import { checkMeaning, checkSpelling } from '../engine/matching';
import type { Question } from '../engine/questions';
import { shuffle } from '../engine/rng';
import type { AnswerRecord } from '../engine/scoring';
import { Arrow, Button, Check, Eyebrow, Feedback, SpeakButton, cx } from './ui';

export interface QuestionProps<Q extends Question = Question> {
  question: Q;
  onComplete: (record: AnswerRecord) => void;
  continueLabel?: string;
  /** Called once the learner has answered (before Continue) — e.g. to reveal context in the margin. */
  onReveal?: () => void;
}

const record = (q: Question, correct: boolean): AnswerRecord => ({ correct, missedWordIds: correct ? [] : q.wordIds });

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
  return (
    <div className="animate-fade mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
      <Button variant="ink" autoFocus onClick={onClick} className="sm:min-w-44">
        {label} <Arrow />
      </Button>
      {children}
      <span className="hidden font-mono text-[11px] uppercase tracking-[0.08em] text-muted lg:inline">↵ Enter</span>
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
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement)?.tagName === 'INPUT') return;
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
              ? 'font-serif text-[24px] leading-snug sm:text-[30px]'
              : 'font-display text-[52px] leading-[1] tracking-[-0.01em] sm:text-[72px]',
          )}
        >
          {q.focus}
        </p>
      )}
      {q.chips && (
        <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 font-serif text-[19px]">
          {q.chips.map((c) => (
            <span key={c} className="border-b border-ink/40">
              {c}
            </span>
          ))}
          <span className="min-w-16 border-b-2 border-dashed border-accent text-center text-accent">?</span>
        </div>
      )}
      <div className="mt-8 border-t border-ink" role="list">
        {q.options.map((o, i) => {
          const isAnswer = isRight(o.id);
          const isPicked = o.id === picked;
          const state = picked === null ? 'idle' : isAnswer ? 'right' : isPicked ? 'wrong' : 'dim';
          return (
            <button
              key={o.id}
              role="listitem"
              disabled={picked !== null}
              onClick={() => pick(o.id)}
              aria-label={state === 'right' ? `${o.label} — correct answer` : state === 'wrong' ? `${o.label} — your answer, incorrect` : undefined}
              className={cx(
                'group flex min-h-14 w-full items-baseline gap-4 border-b border-line px-1 py-3.5 text-left font-serif text-[18px] leading-snug transition-colors duration-150 sm:text-[19px]',
                state === 'idle' && 'hover:bg-accent-soft/50',
                state === 'right' && 'text-good',
                state === 'wrong' && 'text-bad line-through decoration-[1.5px]',
                state === 'dim' && 'text-muted',
              )}
            >
              <span
                className={cx(
                  'w-5 shrink-0 font-mono text-[13px] no-underline',
                  state === 'idle' ? 'text-muted group-hover:text-accent' : state === 'right' ? 'text-good' : state === 'wrong' ? 'text-bad' : 'text-muted/60',
                )}
                aria-hidden
              >
                {i + 1}
              </span>
              <span className="flex-1">{o.label}</span>
              {state === 'right' && <Check className="h-4 w-4 shrink-0 self-center" />}
              {state === 'wrong' && <span aria-hidden className="shrink-0 self-center text-[15px] no-underline">✕</span>}
            </button>
          );
        })}
      </div>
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
  return (
    <div>
      <Eyebrow>{yes} or {no.toLowerCase()}?</Eyebrow>
      <p className="mt-3 font-serif text-2xl leading-snug tracking-tight sm:text-3xl">{q.prompt}</p>
      <div className="mt-8 grid grid-cols-2 gap-3">
        {[true, false].map((v) => {
          const state = answer === null ? 'idle' : v === q.answer ? 'right' : v === answer ? 'wrong' : 'dim';
          return (
            <button
              key={String(v)}
              disabled={answer !== null}
              onClick={() => {
                setAnswer(v);
                onReveal?.();
              }}
              className={cx(
                'h-16 rounded-xl border text-lg font-semibold tracking-wide transition-all duration-200',
                state === 'idle' && 'border-line bg-card hover:border-accent/50 hover:bg-accent-soft/40',
                state === 'right' && 'animate-pop border-good/40 bg-good-soft text-good',
                state === 'wrong' && 'animate-shake border-bad/40 bg-bad-soft text-bad',
                state === 'dim' && 'border-line bg-card opacity-45',
              )}
            >
              {v ? yes : no}
            </button>
          );
        })}
      </div>
      {answer !== null && (
        <div className="mt-6">
          <Feedback correct={correct} title={word?.word}>
            The answer is <strong className="font-semibold text-ink">{(q.answer ? yes : no).toLowerCase()}</strong>.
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

  const tile = (active: boolean, isMatched: boolean, flash: boolean) =>
    cx(
      'w-full rounded-xl border px-3 py-3 text-left text-[14px] leading-snug transition-all duration-200 sm:px-4 sm:text-[15px]',
      isMatched && 'border-good/30 bg-good-soft text-ink/60',
      !isMatched && active && 'border-accent bg-accent-soft ring-2 ring-accent/20',
      !isMatched && !active && 'border-line bg-card hover:border-accent/50',
      flash && 'animate-shake border-bad/50 bg-bad-soft',
    );

  return (
    <div>
      <Eyebrow>Matching</Eyebrow>
      <p className="mt-3 font-serif text-2xl leading-snug tracking-tight">{q.prompt}</p>
      <p className="mt-2 text-sm text-muted">Tap a word, then its meaning.</p>
      <div className="mt-6 grid grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] gap-x-3 gap-y-2.5 sm:gap-x-5">
        <div className="space-y-2.5">
          {q.pairs.map((p) => (
            <button
              key={p.key}
              onClick={() => pickLeft(p.key)}
              disabled={matched.has(p.key)}
              aria-pressed={left === p.key}
              className={cx(tile(left === p.key, matched.has(p.key), wrongFlash.includes(`l:${p.key}`)), 'font-semibold')}
            >
              <span className="flex items-center justify-between gap-2">
                {p.left}
                {matched.has(p.key) && <Check className="h-4 w-4 shrink-0 text-good" />}
              </span>
            </button>
          ))}
        </div>
        <div className="space-y-2.5">
          {right.map((p) => (
            <button
              key={p.key}
              onClick={() => pickRight(p.key)}
              disabled={matched.has(p.key)}
              aria-pressed={rightSel === p.key}
              className={tile(rightSel === p.key, matched.has(p.key), wrongFlash.includes(`r:${p.key}`))}
            >
              {p.right}
            </button>
          ))}
        </div>
      </div>
      {done && (
        <div className="mt-6">
          <Feedback correct={missed.size === 0} label={missed.size === 0 ? 'All matched — no slips' : `All matched · ${missed.size} slip${missed.size > 1 ? 's' : ''}`}>
            {missed.size > 0 && <>Worth another look: {q.pairs.filter((p) => missed.has(p.key)).map((p) => p.left).join(', ')}.</>}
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
      <p className="mt-3 font-serif text-2xl leading-snug tracking-tight">{q.definition}</p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-2 font-serif text-3xl sm:text-4xl">
        {q.parts.map((p, i) => (
          <span key={i} className="flex items-center gap-2">
            {i > 0 && <span className="text-muted/60 text-2xl">+</span>}
            {i === q.blank ? (
              <span
                className={cx(
                  'inline-flex min-w-28 items-center justify-center rounded-xl border-2 border-dashed px-3 py-1 transition-all',
                  picked === null && 'border-line-strong text-muted/50',
                  picked !== null && correct && 'animate-pop border-solid border-good/50 bg-good-soft text-good',
                  picked !== null && !correct && 'animate-shake border-solid border-bad/40 bg-bad-soft text-bad line-through',
                )}
              >
                {picked ?? '?'}
              </span>
            ) : (
              <span className="rounded-xl bg-accent-soft px-3 py-1 text-accent-strong">{p}</span>
            )}
          </span>
        ))}
      </div>
      <div className="mt-8 grid grid-cols-2 gap-2.5">
        {q.options.map((o) => (
          <button
            key={o}
            disabled={picked !== null}
            onClick={() => setPicked(o)}
            className={cx(
              'h-12 rounded-xl border font-mono text-[15px] transition-all',
              picked === null && 'border-line bg-card hover:border-accent/50 hover:bg-accent-soft/40',
              picked !== null && o === answer && 'border-good/40 bg-good-soft text-good',
              picked !== null && o !== answer && 'border-line bg-card opacity-45',
            )}
          >
            {o}
          </button>
        ))}
      </div>
      {picked !== null && (
        <div className="mt-6">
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
      <Eyebrow>Your turn · What does this mean?</Eyebrow>
      <div className="mt-3 flex items-center gap-2">
        <p className="font-serif text-4xl font-semibold tracking-tight sm:text-5xl">{word.word}</p>
        <SpeakButton text={word.word} />
      </div>
      {word.pronunciation && <p className="mt-1 text-sm tracking-wide text-muted">{word.pronunciation}</p>}
      <form onSubmit={submit} className="mt-7">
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
          className="w-full resize-none rounded-xl border border-line bg-card px-4 py-3.5 text-[16px] leading-relaxed outline-none transition placeholder:text-muted/60 focus:border-accent focus:ring-4 focus:ring-accent/10 disabled:bg-paper"
        />
        {result === null && (
          <>
            <p className="mt-2 text-xs text-muted">The book's exact wording isn't required.</p>
            <div className="mt-5 flex flex-col gap-3 sm:flex-row-reverse">
              <Button type="submit" disabled={!text.trim()} className="sm:min-w-44">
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
        <div className="mt-5">
          <Feedback
            correct={result === 'accepted'}
            label={result === 'accepted' ? 'Yes — that captures it' : result === 'skipped' ? 'Here it is' : 'Compare with the book'}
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
      <p className="mt-3 font-serif text-2xl leading-snug tracking-tight sm:text-3xl">{q.clue}</p>
      <form onSubmit={submit} className="mt-7">
        <label htmlFor={`w-${q.id}`} className="text-sm text-muted">
          Starts with <strong className="font-semibold text-accent">{target[0].toUpperCase()}</strong> · {target.replace(/\s/g, '').length} letters
        </label>
        <div className="mt-2">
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
            className="w-full border-b-2 border-line-strong bg-transparent pb-2 font-serif text-3xl tracking-tight outline-none transition placeholder:text-muted/30 focus:border-accent disabled:text-ink-soft"
          />
        </div>
        {state === 'close' && <p className="animate-rise mt-3 text-sm font-medium text-bad">Almost — check your spelling.</p>}
        {!finished && (
          <div className="mt-6 flex flex-col gap-3 sm:flex-row-reverse">
            <Button type="submit" disabled={!text.trim()} className="sm:min-w-44">
              Check
            </Button>
            <Button type="button" variant="ghost" onClick={() => setState('wrong')}>
              Show the word
            </Button>
          </div>
        )}
      </form>
      {finished && (
        <div className="mt-6">
          <Feedback
            correct={state === 'correct'}
            title={q.answers.join(' · or ')}
            label={state === 'correct' && tries > 1 ? 'Correct on the second try' : undefined}
          >
            {word?.pronunciation && <span className="mr-2 text-muted">{word.pronunciation}</span>}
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
      <p className="mt-3 font-serif text-4xl font-semibold tracking-tight sm:text-5xl">{q.term}</p>
      <p className="mt-4 text-[15px] leading-relaxed text-muted">Work it out from the roots you know, then check the book's answer.</p>
      {!shown ? (
        <Button className="mt-8 w-full sm:w-auto sm:min-w-52" onClick={() => setShown(true)}>
          Show the book's answer
        </Button>
      ) : (
        <div className="animate-rise mt-6">
          <div className="rounded-2xl border border-line bg-card p-5 text-[15px] leading-relaxed text-ink-soft">{q.answer}</div>
          <p className="mt-6 text-sm font-medium">Did you work it out?</p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Button variant="secondary" onClick={() => onComplete({ correct: false, missedWordIds: [] })}>
              Not quite
            </Button>
            <Button onClick={() => onComplete({ correct: true, missedWordIds: [] })}>{continueLabel === 'Finish' ? 'Yes — finish' : 'Yes, I had it'}</Button>
          </div>
        </div>
      )}
    </div>
  );
}
