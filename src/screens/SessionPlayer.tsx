import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { content, type Session } from '../content';
import { FamilyTree, highlightRoot } from '../components/FamilyTree';
import { QuestionView, answerKeysLabel } from '../components/questions';
import { PartProgress, Ribbon, SessionContents } from '../components/book';
import { Arrow, Button, ButtonLink, Eyebrow, Lock, SpeakButton, cx } from '../components/ui';
import { minutesLeftInPart, partAt, partFigures, partsOf, type Part } from '../engine/parts';
import { newSeed } from '../engine/rng';
import { scoreSession, type AnswerRecord } from '../engine/scoring';
import { estimateMinutes, planSession, type SessionPlan, type Step } from '../engine/steps';
import { useActiveTime } from '../state/activeTime';
import {
  completeSession,
  markSeen,
  recordActivity,
  recordWordResult,
  sessionStatus,
  startRun,
  updateRun,
  useProgress,
} from '../state/progress';
import { useSettings } from '../state/settings';

export function SessionRoute() {
  const n = Number(useParams().number);
  const progress = useProgress();
  const session = content.sessionByNumber(n);
  const status = Number.isInteger(n) && n >= 1 && n <= content.totalSessions ? sessionStatus(progress, n) : null;

  if (!status) return <Unavailable title="That session doesn't exist." />;
  if (status === 'locked') {
    return (
      <Unavailable title={`Session ${n} is locked`}>
        Complete Session {n - 1} to unlock it — the book builds each session on the last.
      </Unavailable>
    );
  }
  if (!session) {
    return (
      <Unavailable title={`Session ${n} hasn't been imported yet`}>
        Add <code className="rounded bg-ink/5 px-1.5 py-0.5 text-[0.8125rem]">source/session-{String(n).padStart(2, '0')}/session.yaml</code> and run{' '}
        <code className="rounded bg-ink/5 px-1.5 py-0.5 text-[0.8125rem]">npm run ingest</code>.
      </Unavailable>
    );
  }
  return <SessionPlayer key={session.id} session={session} />;
}

function Unavailable({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mx-auto max-w-lg px-4 py-24 sm:px-6">
      <Lock className="h-5 w-5 text-muted" />
      <h1 className="mt-5 font-display text-[2.5rem] leading-tight">{title}</h1>
      {children && <p className="mt-4 font-serif text-[1.125rem] leading-relaxed text-ink-soft">{children}</p>}
      <ButtonLink to="/learn" variant="secondary" className="mt-9">
        Back to your journey
      </ButtonLink>
    </div>
  );
}

function SessionPlayer({ session }: { session: Session }) {
  const navigate = useNavigate();
  const progress = useProgress();
  const run = progress.runs[session.id];
  // Set once the last step is done. Finishing removes the run at once, but the move to the results
  // page lands a moment later; this stops the player starting a fresh run in between. It lives only
  // as long as this player: opening the session again mounts a new one, which starts a run as usual.
  const finished = useRef(false);
  useActiveTime();

  useEffect(() => {
    if (!run && !finished.current) startRun(session.id, newSeed());
  }, [run, session.id]);

  const plan = useMemo(() => (run ? planSession(session, run.seed) : null), [session, run?.seed]);
  const parts = useMemo(() => (plan ? partsOf(plan) : []), [plan]);
  // Which step's answer has been given (so the margin may reveal the word's family).
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  // End-of-part checkpoint: shown *between* two existing steps. The saved stepIndex
  // already points at the next part, so stopping here resumes exactly as before.
  const [checkpointAt, setCheckpointAt] = useState<number | null>(null);

  // Esc leaves the session (progress is saved on every step).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !(e.target as HTMLElement)?.closest?.('input, textarea')) navigate('/');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);

  if (!run || !plan) return null;

  const index = Math.min(run.stepIndex, plan.steps.length - 1);
  const step = plan.steps[index];
  const part = partAt(parts, index)!;
  const revealed = step.type !== 'question' || revealedKey === step.key;

  const advance = (answer?: AnswerRecord) => {
    const answers = answer ? { ...run.answers, [step.key]: answer } : run.answers;
    if (step.type === 'question' && answer) {
      const missed = new Set(answer.missedWordIds);
      const hit = step.question.wordIds.filter((id) => !missed.has(id));
      if (hit.length) recordWordResult(hit, true);
      if (missed.size) recordWordResult([...missed], false);
    }
    if (step.type === 'word') markSeen([step.wordId]);

    if (index >= plan.steps.length - 1) {
      finished.current = true;
      completeSession(session.id, scoreSession(plan, answers));
      navigate(`/session/${session.number}/results`, { replace: true });
      return;
    }
    updateRun(session.id, { stepIndex: index + 1, answers });
    const finishedPart = parts.find((p) => p.end === index + 1);
    if (finishedPart) {
      const { answered, rightFirstTime } = partFigures(plan, finishedPart, answers);
      recordActivity({
        kind: 'part',
        title: `Session ${session.number} · Part ${finishedPart.number} of ${parts.length} finished`,
        detail: answered ? `${finishedPart.title} · ${rightFirstTime} of ${answered} right first time` : finishedPart.title,
      });
      setCheckpointAt(index + 1);
    }
    window.scrollTo({ top: 0 });
  };

  const atCheckpoint = checkpointAt === index;

  return (
    <div className="min-h-dvh">
      <PlayerHeader plan={plan} index={index} parts={parts} part={part} />
      {/* Phone: one column. Desktop: a dictionary page — the step, and a margin. */}
      <main className="mx-auto max-w-2xl px-4 pb-24 pt-8 sm:px-6 sm:pt-12 lg:grid lg:max-w-[1200px] lg:grid-cols-12 lg:px-6 xl:px-0">
        {atCheckpoint ? (
          <>
            <div key={`checkpoint:${index}`} className="animate-rise lg:col-span-7">
              <Checkpoint
                plan={plan}
                parts={parts}
                next={part}
                answers={run.answers}
                onReadOn={() => setCheckpointAt(null)}
                onStop={() => navigate('/')}
              />
            </div>
            <aside className="hidden lg:col-span-4 lg:col-start-9 lg:block lg:border-l lg:border-line lg:pl-10">
              <SessionContents parts={parts} index={index} />
            </aside>
          </>
        ) : (
          <>
            <div key={step.key} className="animate-rise lg:col-span-7">
              <StepView step={step} plan={plan} onNext={advance} onReveal={() => setRevealedKey(step.key)} />
            </div>
            <SessionMargin plan={plan} part={part} step={step} revealed={revealed} />
          </>
        )}
      </main>
    </div>
  );
}

// ---- Header: always answers "where am I?" ----------------------------------------------

function positionLabel(plan: SessionPlan, index: number) {
  const step = plan.steps[index];
  if (step.type === 'intro') return 'Introduction';
  const wordId = 'wordId' in step ? step.wordId : undefined;
  if ((step.type === 'idea' || step.type === 'word' || (step.type === 'question' && step.phase === 'Discover')) && wordId) {
    const i = plan.discoveryOrder.indexOf(wordId);
    if (i >= 0) return `Word ${i + 1} of ${plan.discoveryOrder.length}`;
  }
  const rootId =
    step.type === 'family' ? step.rootId : step.type === 'question' && step.question.kind === 'choice' && !step.source ? step.question.rootId : undefined;
  if (step.phase === 'Roots' && rootId) {
    const i = plan.rootOrder.indexOf(rootId);
    if (i >= 0) return `Root ${i + 1} of ${plan.rootOrder.length}`;
  }
  if (step.type === 'topic') return 'New topic';
  if (step.type === 'question' && (step.phase === 'Challenge' || plan.session.kind === 'review')) {
    const qs = plan.steps.filter((s) => s.type === 'question' && (plan.session.kind === 'review' || s.phase === 'Challenge'));
    return `Question ${qs.indexOf(step) + 1} of ${qs.length}`;
  }
  if (step.type === 'question' && step.source) return 'From the book';
  return step.phase === 'Practice' ? 'Practice' : step.phase;
}

/** The running head: where you are in the book, the session and the part. */
function PlayerHeader({ plan, index, parts, part }: { plan: SessionPlan; index: number; parts: Part[]; part: Part }) {
  return (
    <header className="sticky top-0 z-20 bg-paper/92 backdrop-blur-md">
      <div className="mx-auto max-w-2xl px-4 pt-3 sm:px-6 lg:max-w-[1200px] lg:px-6 xl:px-0">
        <div className="flex items-center gap-3 border-b border-ink pb-3">
          <Link
            to="/"
            aria-label="Leave session (progress is saved)"
            title="Leave — your progress is saved"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-card text-muted transition hover:border-line-strong hover:text-ink active:scale-95"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </Link>
          <div className="flex min-w-0 flex-1 items-baseline gap-3">
            <p className="shrink-0 font-mono text-[0.6875rem] font-medium uppercase tracking-[0.08em] text-ink">
              Session {plan.session.number} of {content.totalSessions}
            </p>
            <p className="hidden truncate font-serif text-[0.9375rem] italic text-ink-soft sm:block">{plan.session.title}</p>
          </div>
          <p className="shrink-0 truncate font-sans text-[0.8125rem] font-semibold text-ink">{positionLabel(plan, index)}</p>
        </div>
        <PartProgress parts={parts} index={index} className="mt-2.5" />
        <div className="flex items-baseline justify-between gap-3 pb-2.5 pt-2">
          <p className="truncate font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">
            Part {part.number} of {parts.length} · {part.title}
          </p>
          <p className="hidden shrink-0 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted sm:block">
            ~{minutesLeftInPart(plan, part, index)} min left in this part
          </p>
        </div>
      </div>
    </header>
  );
}

/**
 * Desktop margin: this part's roots, the current word's family (only once the
 * learner has answered, so it never gives the answer away), and the keys unless hints are off.
 */
function SessionMargin({ plan, part, step, revealed }: { plan: SessionPlan; part: Part; step: Step; revealed: boolean }) {
  const { keyboardHints } = useSettings();
  const partRoots = [
    ...new Set(
      plan.steps.slice(part.start, part.end).flatMap((s) =>
        s.type === 'family' ? [s.rootId] : s.type === 'question' && s.question.kind === 'choice' && s.question.rootId ? [s.question.rootId] : [],
      ),
    ),
  ].map((id) => content.root(id));

  // The intro gets the whole session's contents instead.
  if (step.type === 'intro') {
    return (
      <aside className="hidden lg:col-span-4 lg:col-start-9 lg:block lg:border-l lg:border-line lg:pl-10" aria-label="Margin notes">
        <SessionContents parts={partsOf(plan)} index={0} />
      </aside>
    );
  }
  // The family is shown for a new word, and for single-word questions that reveal on answering.
  const familyStep = step.type === 'word' || (step.type === 'question' && (step.question.kind === 'choice' || step.question.kind === 'yesno') && step.question.wordIds.length === 1);
  // Name only the answer keys this question really has (book choices have three options; Same / Opposite has none).
  const answerKeys = step.type === 'question' ? answerKeysLabel(step.question) : null;
  const wordId = !familyStep ? undefined : 'wordId' in step && step.wordId ? step.wordId : step.type === 'question' ? step.question.wordIds[0] : undefined;
  const word = wordId ? content.word(wordId) : undefined;
  // Prefer the root the book introduces this word under; otherwise its largest family.
  const taughtUnder = plan.steps.find((s) => s.type === 'word' && s.wordId === wordId && s.rootId);
  const preferred = taughtUnder && taughtUnder.type === 'word' ? taughtUnder.rootId : undefined;
  const family = word
    ? word.roots
        .map((r) => ({ root: content.root(r), members: content.familyOf(r, plan.session.number) }))
        .filter((f) => f.members.length >= 2)
        .sort((a, b) => (b.root.id === preferred ? 1 : 0) - (a.root.id === preferred ? 1 : 0) || b.members.length - a.members.length)[0]
    : undefined;

  return (
    <aside className="hidden lg:col-span-4 lg:col-start-9 lg:block lg:border-l lg:border-line lg:pl-10" aria-label="Margin notes">
      <Eyebrow>In this part</Eyebrow>
      <p className="mt-2 font-display text-[1.75rem] leading-tight">{part.title}</p>
      {partRoots.length > 0 && (
        <p className="mt-2 font-serif text-[0.9375rem] leading-relaxed text-ink-soft">{partRoots.map((r) => r.value).join(' · ')}</p>
      )}

      {family && (
        <div className="mt-7 border-t border-line pt-6">
          <Eyebrow>
            Root family · {family.root.value} ({family.root.meaning})
          </Eyebrow>
          {revealed ? (
            <ul className="mt-3 space-y-1.5 font-serif text-[1.0625rem]">
              {family.members.slice(0, 10).map((m) => {
                const earlier = m.sessionId !== plan.session.id;
                const now = m.id === word!.id;
                return (
                  <li key={m.id} className={cx('flex items-baseline gap-2', now && '-mx-2 bg-accent-soft/70 px-2', earlier && 'text-muted')}>
                    <span>{highlightRoot(m.word, family.root.value)}</span>
                    {now && <span className="font-mono text-[0.625rem] uppercase tracking-[0.08em] text-accent">now</span>}
                    {earlier && <span className="font-mono text-[0.625rem] text-muted">S{content.sessionNumber(m)}</span>}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-3 font-serif text-[0.9375rem] italic text-muted">The family appears here once you've answered.</p>
          )}
        </div>
      )}

      {keyboardHints === 'show' && (
        <div className="mt-7 border-t border-line pt-6">
          <Eyebrow>Keys</Eyebrow>
          <p className="mt-2 font-mono text-[0.75rem] text-muted">{answerKeys ? `${answerKeys} answer · ↵ continue · esc leave` : '↵ continue · esc leave'}</p>
        </div>
      )}
    </aside>
  );
}

// ---- Steps ---------------------------------------------------------------------------

function StepView({
  step,
  plan,
  onNext,
  onReveal,
}: {
  step: Step;
  plan: SessionPlan;
  onNext: (a?: AnswerRecord) => void;
  onReveal?: () => void;
}) {
  const session = plan.session;
  switch (step.type) {
    case 'intro':
      return session.kind === 'review' ? (
        <ReviewIntro plan={plan} onStart={() => onNext()} />
      ) : (
        <IntroStep plan={plan} onStart={() => onNext()} />
      );
    case 'topic':
      return (
        <div className="py-8 sm:py-14">
          <Eyebrow>Session {session.number} · Origins and related words</Eyebrow>
          <hr className="mt-5 border-0 border-t-[3px] border-double border-ink" />
          <h2 className="mt-8 font-display text-[2.75rem] italic leading-[1.05] sm:text-[3.75rem]">{step.heading}</h2>
          <Button variant="ink" className="mt-12 w-full sm:w-auto sm:min-w-52" onClick={() => onNext()}>
            Continue <Arrow />
          </Button>
        </div>
      );
    case 'idea': {
      const word = content.word(step.wordId);
      const i = plan.discoveryOrder.indexOf(step.wordId);
      return (
        <article>
          <Eyebrow>
            Idea {i + 1} of {plan.discoveryOrder.length}
          </Eyebrow>
          <h2 className="mt-4 font-display text-[2.5rem] italic leading-[1.05] sm:text-[3.25rem]">{word.idea?.title}</h2>
          <p className="mt-7 max-w-[62ch] font-serif text-[1.1875rem] leading-[1.7] text-ink-soft sm:text-[1.25rem]">{word.idea?.text}</p>
          <div className="mt-10 border-t border-line pt-6">
            <p className="font-serif text-[1rem] italic text-muted">The book always begins with the idea. Which word names this person?</p>
            <Button variant="ink" className="mt-5 w-full sm:w-auto sm:min-w-52" onClick={() => onNext()}>
              Reveal the word
            </Button>
          </div>
        </article>
      );
    }
    case 'word': {
      const word = content.word(step.wordId);
      const root = step.rootId ? content.root(step.rootId) : null;
      const roots = word.roots.map((r) => content.root(r)).filter((r) => content.sessionNumber(r) <= session.number);
      return (
        <article>
          <Eyebrow>
            {word.revisitOf
              ? `Revisited · first met in Session ${content.sessionOfWord(word.revisitOf).number}`
              : root
                ? `Built on ${root.value} · ${root.meaning}`
                : 'The word'}
          </Eyebrow>
          {/* The entry: headword · respelling · part of speech */}
          <div className="mt-4 flex items-center gap-2">
            <h2 lang="en" className="animate-rise font-display text-[3.25rem] leading-[1] tracking-[-0.01em] sm:text-[4.5rem]">
              {word.word}
            </h2>
            <SpeakButton text={word.word} />
          </div>
          <p className="mt-3 flex flex-wrap items-baseline gap-x-3">
            {word.pronunciation && <span className="font-mono text-[0.9375rem] text-ink-soft">{word.pronunciation}</span>}
            {word.partOfSpeech && <i className="font-serif text-[1rem] text-muted">{word.partOfSpeech}</i>}
          </p>
          <div className="mt-7 border-t border-ink pt-6">
            <p className="font-serif text-[1.375rem] leading-[1.5] text-ink sm:text-[1.5rem]">{word.definition}</p>
            {roots.length > 0 && (
              <p className="mt-3 font-serif text-[1rem] text-ink-soft">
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
          </div>
          {word.explanation && (
            <p className="mt-6 max-w-[64ch] font-serif text-[1.0625rem] leading-[1.65] text-ink-soft">{word.explanation}</p>
          )}
          {word.examples.map((e) => (
            <blockquote key={e} className="mt-5 max-w-[64ch] border-l-2 border-line-strong pl-4 font-serif text-[1.0625rem] italic leading-relaxed text-ink-soft">
              {e}
            </blockquote>
          ))}
          <Button variant="ink" className="mt-10 w-full sm:w-auto sm:min-w-52" onClick={() => onNext()}>
            Got it
          </Button>
        </article>
      );
    }
    case 'family': {
      const root = content.root(step.rootId);
      return (
        <div>
          <Eyebrow>Word family</Eyebrow>
          <h2 className="mt-3 font-display text-[2.25rem] leading-tight sm:text-[2.75rem]">
            Words built on <i className="text-accent">{root.value}</i>
          </h2>
          <p className="mt-2 font-serif text-[1.0625rem] italic text-muted">Tap any word for its entry.</p>
          <div className="mt-8">
            <FamilyTree root={root} upto={session.number} />
          </div>
          <Button variant="ink" className="mt-10 w-full sm:w-auto sm:min-w-52" onClick={() => onNext()}>
            Continue <Arrow />
          </Button>
        </div>
      );
    }
    case 'pronounce':
      return (
        <div>
          <p className="flex items-center gap-2 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-ink-soft">
            <BookIcon /> From the book · Can you pronounce the words?
          </p>
          <h2 className="mt-4 font-display text-[2.25rem] leading-tight sm:text-[2.75rem]">Say each word aloud</h2>
          <p className="mt-3 max-w-[60ch] font-serif text-[1.0625rem] italic leading-relaxed text-ink-soft">
            As you hear a word in your own voice, think of its meaning. Tap the speaker to check yourself.
          </p>
          <ul className="mt-7 border-t border-ink">
            {step.wordIds.map((id) => {
              const w = content.word(id);
              return (
                <li key={id} className="flex items-center gap-3 border-b border-line py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block font-serif text-[1.1875rem]">{w.word}</span>
                    <span className="block truncate font-serif text-[0.875rem] italic text-muted">{w.definition}</span>
                  </span>
                  <span className="hidden font-mono text-[0.8125rem] text-ink-soft sm:block">{w.pronunciation}</span>
                  <SpeakButton text={w.word} />
                </li>
              );
            })}
          </ul>
          <Button variant="ink" className="mt-9 w-full sm:w-auto sm:min-w-52" onClick={() => onNext()}>
            I've said them all
          </Button>
        </div>
      );
    case 'banner':
      return (
        <div className="py-8 sm:py-14">
          <Eyebrow>{step.phase === 'Challenge' ? `Session ${session.number} · the challenge` : step.phase}</Eyebrow>
          <hr className="mt-5 border-0 border-t-[3px] border-double border-ink" />
          <h2 className="mt-8 font-display text-[2.75rem] leading-[1.05] sm:text-[3.75rem]">{step.title}</h2>
          <p className="mt-5 max-w-[48ch] font-serif text-[1.1875rem] italic leading-relaxed text-ink-soft">{step.body}</p>
          {step.phase === 'Challenge' ? (
            <Button className="mt-12 w-full sm:w-auto sm:min-w-60" onClick={() => onNext()}>
              Begin the challenge <Arrow />
            </Button>
          ) : (
            <Button variant="ink" className="mt-12 w-full sm:w-auto sm:min-w-52" onClick={() => onNext()}>
              Continue <Arrow />
            </Button>
          )}
        </div>
      );
    case 'question':
      return (
        <div>
          {step.source && step.phase !== 'Challenge' && (
            <p className="mb-6 flex items-center gap-2 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-ink-soft">
              <BookIcon /> From the book · {step.source}
            </p>
          )}
          <QuestionView question={step.question} onComplete={onNext} onReveal={onReveal} />
        </div>
      );
  }
}

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <div className="border-l border-line pl-4 first:border-l-0 first:pl-0">
      <p className="font-display text-[2.5rem] leading-none">{n}</p>
      <p className="mt-1.5 font-serif text-[0.9375rem] italic text-muted">{label}</p>
    </div>
  );
}

function IntroStep({ plan, onStart }: { plan: SessionPlan; onStart: () => void }) {
  const s = plan.session;
  const chapter = content.chapter(s.chapter);
  const parts = partsOf(plan);
  const nWords = s.wordIds.length;
  const nRoots = content.rootsUsedBy(s).length;
  const nFamilies = content.rootsUsedBy(s).filter((r) => content.familyOf(r.id, s.number).length >= 3).length;
  const drillItems = plan.steps.filter((x) => x.type === 'question' && x.source).length;
  const stats = [
    nWords ? { n: nWords, label: nWords === 1 ? 'new word' : 'new words' } : { n: drillItems, label: 'drill questions' },
    nRoots ? { n: nRoots, label: nRoots === 1 ? 'root' : 'roots' } : null,
    nFamilies ? { n: nFamilies, label: nFamilies === 1 ? 'word family' : 'word families' } : null,
    { n: parts.length, label: parts.length === 1 ? 'part' : 'parts' },
  ].filter((x): x is { n: number; label: string } => !!x);

  return (
    <div className="pt-2">
      <Eyebrow>
        Chapter {s.chapter} · {chapter?.title}
      </Eyebrow>
      <div className="mt-5 flex items-start gap-4">
        <Ribbon className="mt-3 h-[34px] w-[14px] sm:h-[44px] sm:w-[18px]" />
        <div>
          <h1 className="font-display text-[3.75rem] leading-[0.95] sm:text-[5.25rem]">Session {s.number}</h1>
          <p className="mt-3 font-serif text-[1.25rem] italic text-ink-soft sm:text-[1.5rem]">
            {s.title}
            {s.subtitle && <span className="text-muted"> — {s.subtitle}</span>}
          </p>
        </div>
      </div>
      {s.intro && <p className="mt-8 max-w-[62ch] font-serif text-[1.1875rem] leading-[1.7] text-ink-soft">{s.intro}</p>}

      <div className="mt-9 border-t border-ink pt-6">
        <Eyebrow>{nWords ? 'Today’s session will introduce' : 'A drill session — no new words, practice on the whole chapter'}</Eyebrow>
        <div className="mt-5 flex flex-wrap gap-x-6 gap-y-4">
          {stats.map((x) => (
            <Stat key={x.label} {...x} />
          ))}
        </div>
        <p className="mt-5 text-[0.875rem] text-muted">
          Estimated time · {estimateMinutes(plan)} · you can stop at the end of any part
        </p>
      </div>

      {s.teaser && (
        <div className="mt-9 border-l-2 border-accent pl-5">
          <Eyebrow>Teaser preview</Eyebrow>
          <p className="mt-2 font-serif text-[1.1875rem]">{s.teaser.prompt}</p>
          <ul className="mt-3 space-y-1 font-serif text-[1.0625rem] italic text-ink-soft">
            {s.teaser.items.map((t) => (
              <li key={t}>— {t}</li>
            ))}
          </ul>
        </div>
      )}

      <Button className="mt-11 h-[60px] w-full px-9 text-[1.0625rem] sm:w-auto" onClick={onStart}>
        Start session <Arrow />
      </Button>
    </div>
  );
}

function ReviewIntro({ plan, onStart }: { plan: SessionPlan; onStart: () => void }) {
  const s = plan.session;
  const [from, to] = s.covers!;
  const questions = plan.steps.filter((x) => x.type === 'question').length;
  return (
    <div className="pt-2">
      <Eyebrow className="text-accent">Comprehensive Review</Eyebrow>
      <h1 className="mt-5 font-display text-[3.25rem] leading-[0.98] sm:text-[4.75rem]">{s.title}</h1>
      <p className="mt-5 font-serif text-[1.3125rem] italic text-ink-soft">
        You&rsquo;ve completed Sessions {from}–{to}. Let&rsquo;s see what you remember.
      </p>
      {s.intro && <p className="mt-6 max-w-[62ch] font-serif text-[1.125rem] leading-[1.7] text-ink-soft">{s.intro}</p>}
      <div className="mt-9 border-t border-ink pt-6">
        <div className="flex flex-wrap gap-x-6 gap-y-4">
          <Stat n={plan.reviewWordIds.length} label="words covered" />
          <Stat n={questions} label="questions" />
          <Stat n={partsOf(plan).length} label="parts" />
        </div>
        <p className="mt-5 text-[0.875rem] text-muted">No new words — only what you’ve already learned. Estimated time · {estimateMinutes(plan)}</p>
      </div>
      <Button className="mt-11 h-[60px] w-full px-9 text-[1.0625rem] sm:w-auto" onClick={onStart}>
        Start review <Arrow />
      </Button>
    </div>
  );
}

/**
 * End of a part: a natural place to stop. Purely a screen state between two
 * existing steps — the session's order and the saved position are unchanged.
 * Exported for tests.
 */
export function Checkpoint({
  plan,
  parts,
  next,
  answers,
  onReadOn,
  onStop,
}: {
  plan: SessionPlan;
  parts: Part[];
  next: Part;
  answers: Record<string, AnswerRecord>;
  onReadOn: () => void;
  onStop: () => void;
}) {
  const done = parts[next.number - 2];
  const words = done ? plan.steps.slice(done.start, done.end).flatMap((s) => (s.type === 'word' ? [content.word(s.wordId).word] : [])) : [];
  const answered = done ? plan.steps.slice(done.start, done.end).filter((s) => s.type === 'question').length : 0;
  const figures = done ? partFigures(plan, done, answers) : null;
  return (
    <div className="pt-4 sm:pt-10">
      <Eyebrow>
        Session {plan.session.number} · end of part {done?.number ?? 1} of {parts.length}
      </Eyebrow>
      <Ribbon className="mt-7" />
      <h2 className="mt-6 font-display text-[2.75rem] leading-[1.02] sm:text-[3.75rem]">
        A good place to
        <br />
        set the book down.
      </h2>
      <p className="mt-5 max-w-[48ch] font-serif text-[1.1875rem] italic leading-relaxed text-ink-soft">
        {(() => {
          const title = done?.title.replace(/ · \d+ of \d+$/, '') ?? 'This part';
          // "on love, hate, and marriage" reads well for the book's headings, not for generic part names.
          const generic = ['The ideas', 'New words', 'Using the words', 'Your turn', 'Chapter drills', 'The book’s test'].includes(title);
          if (words.length > 1) {
            return `${words.length} words${generic ? '' : ` on ${title}`} — ${words[0]} to ${words[words.length - 1]}.`;
          }
          return `${title} — ${answered} question${answered === 1 ? '' : 's'} answered.`;
        })()}
      </p>
      {figures && figures.answered > 0 && (
        <dl className="mt-8 grid max-w-[560px] grid-cols-2 border-t border-ink">
          <div className="border-b border-r border-line py-4 pr-4">
            <dt className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Right first time</dt>
            <dd className="mt-1 font-serif text-[1.375rem]">
              {figures.rightFirstTime} <span className="text-[1rem] text-muted">of {figures.answered}</span>
            </dd>
          </div>
          <div className="border-b border-line py-4 pl-4">
            <dt className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Marked for review</dt>
            <dd className="mt-1 font-serif text-[1.375rem]">
              {figures.toReview.length} <span className="text-[1rem] text-muted">{figures.toReview.length === 1 ? 'word' : 'words'}</span>
            </dd>
            {figures.toReview.length > 0 && (
              <dd className="mt-1 font-serif text-[0.875rem] italic text-ink-soft">
                {figures.toReview.slice(0, 6).map((id) => content.word(id).word).join(', ')}
                {figures.toReview.length > 6 && ` +${figures.toReview.length - 6}`}
              </dd>
            )}
          </div>
        </dl>
      )}
      <PartProgress parts={parts} index={next.start} className="mt-9 max-w-[560px]" label="Parts completed" />
      <p className="mt-3 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">
        Next · Part {next.number} · {next.title} · ~{Math.max(1, Math.round(next.seconds / 60))} min
      </p>
      <div className="mt-10 flex flex-col gap-3 sm:flex-row">
        <Button autoFocus onClick={onReadOn} className="sm:min-w-56">
          Read on — Part {next.number} <Arrow />
        </Button>
        <Button variant="secondary" onClick={onStop}>
          Stop here · progress saved
        </Button>
      </div>
    </div>
  );
}

function BookIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 19.5V5a2 2 0 0 1 2-2h14v16H6.5A2.5 2.5 0 0 0 4 21.5v-2Z" />
      <path d="M20 19v3H6.5" />
    </svg>
  );
}
