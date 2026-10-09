import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { content, type Session } from '../content';
import { FamilyTree } from '../components/FamilyTree';
import { QuestionView } from '../components/questions';
import { PartProgress } from '../components/book';
import { Arrow, Button, ButtonLink, Card, Eyebrow, Lock, SpeakButton, cx } from '../components/ui';
import { minutesLeftInPart, partAt, partsOf, type Part } from '../engine/parts';
import { newSeed } from '../engine/rng';
import { scoreSession, type AnswerRecord } from '../engine/scoring';
import { estimateMinutes, planSession, type SessionPlan, type Step } from '../engine/steps';
import {
  completeSession,
  markSeen,
  recordWordResult,
  sessionStatus,
  startRun,
  updateRun,
  useProgress,
} from '../state/progress';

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
        Add <code className="rounded bg-ink/5 px-1.5 py-0.5 text-[13px]">source/session-{String(n).padStart(2, '0')}/session.yaml</code> and run{' '}
        <code className="rounded bg-ink/5 px-1.5 py-0.5 text-[13px]">npm run ingest</code>.
      </Unavailable>
    );
  }
  return <SessionPlayer key={session.id} session={session} />;
}

function Unavailable({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <span className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-full bg-ink/5 text-muted">
        <Lock className="h-5 w-5" />
      </span>
      <h1 className="font-serif text-2xl font-semibold tracking-tight">{title}</h1>
      {children && <p className="mt-3 leading-relaxed text-muted">{children}</p>}
      <ButtonLink to="/learn" variant="secondary" className="mt-8">
        Back to your journey
      </ButtonLink>
    </div>
  );
}

function SessionPlayer({ session }: { session: Session }) {
  const navigate = useNavigate();
  const progress = useProgress();
  const run = progress.runs[session.id];

  useEffect(() => {
    if (!run) startRun(session.id, newSeed());
  }, [run, session.id]);

  const plan = useMemo(() => (run ? planSession(session, run.seed) : null), [session, run?.seed]);
  const parts = useMemo(() => (plan ? partsOf(plan) : []), [plan]);
  // Which step's answer has been given (so the margin may reveal the word's family).
  const [revealedKey, setRevealedKey] = useState<string | null>(null);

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
      completeSession(session.id, scoreSession(plan, answers));
      navigate(`/session/${session.number}/results`, { replace: true });
      return;
    }
    updateRun(session.id, { stepIndex: index + 1, answers });
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="min-h-dvh">
      <PlayerHeader plan={plan} index={index} parts={parts} part={part} />
      {/* Phone: one column. Desktop: a dictionary page — the step, and a margin. */}
      <main className="mx-auto max-w-2xl px-4 pb-24 pt-8 sm:px-6 sm:pt-12 lg:grid lg:max-w-[1200px] lg:grid-cols-12 lg:px-6 xl:px-0">
        <div key={step.key} className="animate-rise lg:col-span-7">
          <StepView step={step} plan={plan} onNext={advance} onReveal={() => setRevealedKey(step.key)} />
        </div>
        <SessionMargin plan={plan} part={part} step={step} revealed={revealed} />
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
            <p className="shrink-0 font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-ink">
              Session {plan.session.number} of {content.totalSessions}
            </p>
            <p className="hidden truncate font-serif text-[15px] italic text-ink-soft sm:block">{plan.session.title}</p>
          </div>
          <p className="shrink-0 truncate font-sans text-[13px] font-semibold text-ink">{positionLabel(plan, index)}</p>
        </div>
        <PartProgress parts={parts} index={index} className="mt-2.5" />
        <div className="flex items-baseline justify-between gap-3 pb-2.5 pt-2">
          <p className="truncate font-mono text-[11px] uppercase tracking-[0.08em] text-muted">
            Part {part.number} of {parts.length} · {part.title}
          </p>
          <p className="hidden shrink-0 font-mono text-[11px] uppercase tracking-[0.08em] text-muted sm:block">
            ~{minutesLeftInPart(plan, part, index)} min left in this part
          </p>
        </div>
      </div>
    </header>
  );
}

/**
 * Desktop margin: this part's roots, the current word's family (only once the
 * learner has answered, so it never gives the answer away), and the keys.
 */
function SessionMargin({ plan, part, step, revealed }: { plan: SessionPlan; part: Part; step: Step; revealed: boolean }) {
  const partRoots = [
    ...new Set(
      plan.steps.slice(part.start, part.end).flatMap((s) =>
        s.type === 'family' ? [s.rootId] : s.type === 'question' && s.question.kind === 'choice' && s.question.rootId ? [s.question.rootId] : [],
      ),
    ),
  ].map((id) => content.root(id));

  const wordId = 'wordId' in step && step.wordId ? step.wordId : step.type === 'question' ? step.question.wordIds[0] : undefined;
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
      <p className="mt-2 font-display text-[28px] leading-tight">{part.title}</p>
      {partRoots.length > 0 && (
        <p className="mt-2 font-serif text-[15px] leading-relaxed text-ink-soft">{partRoots.map((r) => r.value).join(' · ')}</p>
      )}

      {family && (
        <div className="mt-7 border-t border-line pt-6">
          <Eyebrow>
            Root family · {family.root.value} ({family.root.meaning})
          </Eyebrow>
          {revealed ? (
            <ul className="mt-3 space-y-1.5 font-serif text-[17px]">
              {family.members.slice(0, 10).map((m) => {
                const earlier = m.sessionId !== plan.session.id;
                const now = m.id === word!.id;
                return (
                  <li key={m.id} className={cx('flex items-baseline gap-2', now && '-mx-2 bg-accent-soft/70 px-2', earlier && 'text-muted')}>
                    <span>{highlightRoot(m.word, family.root.value)}</span>
                    {now && <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-accent">now</span>}
                    {earlier && <span className="font-mono text-[10px] text-muted">S{content.session(m.sessionId)!.number}</span>}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-3 font-serif text-[15px] italic text-muted">The family appears here once you've answered.</p>
          )}
        </div>
      )}

      <div className="mt-7 border-t border-line pt-6">
        <Eyebrow>Keys</Eyebrow>
        <p className="mt-2 font-mono text-[12px] text-muted">1–4 answer · ↵ continue · esc leave</p>
      </div>
    </aside>
  );
}

/** Set the root in rubric inside a word: ALTERcation. */
function highlightRoot(word: string, root: string) {
  const r = root.replace(/^-|-$/g, '').toLowerCase().split(/[,\s(]/)[0];
  const i = r.length >= 2 ? word.toLowerCase().indexOf(r) : -1;
  if (i < 0) return word;
  return (
    <>
      {word.slice(0, i)}
      <b className="font-bold text-accent">{word.slice(i, i + r.length)}</b>
      {word.slice(i + r.length)}
    </>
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
        <div className="py-10 sm:py-16">
          <Eyebrow>Session {session.number} · Origins and related words</Eyebrow>
          <h2 className="mt-4 font-serif text-4xl font-semibold italic leading-tight tracking-tight sm:text-5xl">{step.heading}</h2>
          <Button className="mt-10 w-full sm:w-auto sm:min-w-52" onClick={() => onNext()}>
            Continue
          </Button>
        </div>
      );
    case 'idea': {
      const word = content.word(step.wordId);
      const i = plan.discoveryOrder.indexOf(step.wordId);
      return (
        <div>
          <Eyebrow>Idea {i + 1}</Eyebrow>
          <h2 className="mt-3 font-serif text-3xl font-semibold italic leading-tight tracking-tight sm:text-4xl">{word.idea?.title}</h2>
          <p className="mt-5 font-serif text-[19px] leading-[1.65] text-ink-soft">{word.idea?.text}</p>
          <p className="mt-8 text-sm text-muted">The book always begins with the idea. Which word names this person?</p>
          <Button className="mt-4 w-full sm:w-auto sm:min-w-52" onClick={() => onNext()}>
            Reveal the word
          </Button>
        </div>
      );
    }
    case 'word': {
      const word = content.word(step.wordId);
      const root = step.rootId ? content.root(step.rootId) : null;
      const roots = word.roots.map((r) => content.root(r)).filter((r) => content.session(r.sessionId)!.number <= session.number);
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
            <h2 lang="en" className="animate-rise font-display text-[52px] leading-[1] tracking-[-0.01em] sm:text-[72px]">
              {word.word}
            </h2>
            <SpeakButton text={word.word} />
          </div>
          <p className="mt-3 flex flex-wrap items-baseline gap-x-3">
            {word.pronunciation && <span className="font-mono text-[15px] text-ink-soft">{word.pronunciation}</span>}
            {word.partOfSpeech && <i className="font-serif text-[16px] text-muted">{word.partOfSpeech}</i>}
          </p>
          <div className="mt-7 border-t border-ink pt-6">
            <p className="font-serif text-[22px] leading-[1.5] text-ink sm:text-[24px]">{word.definition}</p>
            {roots.length > 0 && (
              <p className="mt-3 font-serif text-[16px] text-ink-soft">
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
            <p className="mt-6 max-w-[64ch] font-serif text-[17px] leading-[1.65] text-ink-soft">{word.explanation}</p>
          )}
          {word.examples.map((e) => (
            <blockquote key={e} className="mt-5 max-w-[64ch] border-l-2 border-line-strong pl-4 font-serif text-[17px] italic leading-relaxed text-ink-soft">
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
          <h2 className="mt-3 font-serif text-3xl font-semibold tracking-tight">
            Words built on <span className="uppercase text-accent">{root.value}</span>
          </h2>
          <p className="mt-2 text-[15px] leading-relaxed text-muted">Tap any word to see what it means and how the root shapes it.</p>
          <div className="mt-8">
            <FamilyTree root={root} upto={session.number} />
          </div>
          <Button className="mt-10 w-full sm:w-auto sm:min-w-52" onClick={() => onNext()}>
            Continue
          </Button>
        </div>
      );
    }
    case 'pronounce':
      return (
        <div>
          <Eyebrow>From the book · Can you pronounce the words?</Eyebrow>
          <h2 className="mt-3 font-serif text-3xl font-semibold tracking-tight">Say each word aloud</h2>
          <p className="mt-2 text-[15px] leading-relaxed text-muted">
            As you hear a word in your own voice, think of its meaning. Tap the speaker to check yourself.
          </p>
          <ul className="mt-6 divide-y divide-line rounded-2xl border border-line bg-card">
            {step.wordIds.map((id) => {
              const w = content.word(id);
              return (
                <li key={id} className="flex items-center gap-3 px-4 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{w.word}</span>
                    <span className="block truncate text-sm text-muted">{w.definition}</span>
                  </span>
                  <span className="hidden text-sm tracking-wide text-ink-soft sm:block">{w.pronunciation}</span>
                  <SpeakButton text={w.word} />
                </li>
              );
            })}
          </ul>
          <Button className="mt-8 w-full sm:w-auto sm:min-w-52" onClick={() => onNext()}>
            I've said them all
          </Button>
        </div>
      );
    case 'banner':
      return (
        <div className="py-10 text-center sm:py-16">
          <Eyebrow>{step.phase}</Eyebrow>
          <h2 className="mt-4 font-serif text-4xl font-semibold tracking-tight sm:text-5xl">{step.title}</h2>
          <p className="mx-auto mt-4 max-w-sm text-[16px] leading-relaxed text-muted">{step.body}</p>
          <Button className="mt-10 min-w-52" onClick={() => onNext()}>
            {step.phase === 'Challenge' ? 'Begin the challenge' : 'Continue'}
          </Button>
        </div>
      );
    case 'question':
      return (
        <div>
          {step.source && step.phase !== 'Challenge' && (
            <p className="mb-6 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-soft">
              <BookIcon /> From the book · {step.source}
            </p>
          )}
          <QuestionView question={step.question} onComplete={onNext} onReveal={onReveal} />
        </div>
      );
  }
}

function IntroStep({ plan, onStart }: { plan: SessionPlan; onStart: () => void }) {
  const s = plan.session;
  const chapter = content.chapter(s.chapter);
  const nWords = s.wordIds.length;
  const nRoots = content.rootsUsedBy(s).length;
  const nFamilies = content.rootsUsedBy(s).filter((r) => content.familyOf(r.id, s.number).length >= 3).length;
  const drillItems = plan.steps.filter((x) => x.type === 'question' && x.source).length;
  const stats = [
    nWords ? { n: nWords, label: nWords === 1 ? 'new word' : 'new words' } : { n: drillItems, label: 'drill questions from the book' },
    nRoots ? { n: nRoots, label: nRoots === 1 ? 'root' : 'roots' } : null,
    nFamilies ? { n: nFamilies, label: nFamilies === 1 ? 'word family' : 'word families' } : null,
  ].filter((x): x is { n: number; label: string } => !!x);

  return (
    <div className="pt-4">
      <Eyebrow>
        Chapter {s.chapter} · {chapter?.title}
      </Eyebrow>
      <h1 className="mt-4 font-serif text-6xl font-semibold tracking-tight sm:text-7xl">Session {s.number}</h1>
      <p className="mt-3 text-xl text-ink-soft">
        {s.title}
        {s.subtitle && <span className="text-muted"> — {s.subtitle}</span>}
      </p>
      {s.intro && <p className="mt-6 font-serif text-[18px] leading-[1.65] text-ink-soft">{s.intro}</p>}

      <div className="mt-8">
        <p className="text-sm font-medium text-muted">
          {nWords ? "Today's session will introduce" : 'A drill session — no new words, practice on the whole chapter'}
        </p>
        <div className="mt-3 flex flex-wrap gap-3">
          {stats.map((x) => (
            <div key={x.label} className="min-w-28 rounded-2xl border border-line bg-card px-4 py-3">
              <p className="font-serif text-3xl font-semibold">{x.n}</p>
              <p className="text-sm text-muted">{x.label}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-sm text-muted">Estimated time · {estimateMinutes(plan)}</p>
      </div>

      {s.teaser && (
        <Card className="mt-8">
          <Eyebrow>Teaser preview</Eyebrow>
          <p className="mt-2 font-serif text-lg">{s.teaser.prompt}</p>
          <ul className="mt-3 space-y-1.5 text-[15px] text-ink-soft">
            {s.teaser.items.map((t) => (
              <li key={t} className="flex gap-2">
                <span className="text-accent">•</span>
                {t}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Button className="mt-10 w-full sm:w-auto sm:min-w-60" onClick={onStart}>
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
    <div className="pt-4">
      <Eyebrow className="text-accent">Comprehensive Review</Eyebrow>
      <h1 className="mt-4 font-serif text-5xl font-semibold tracking-tight sm:text-6xl">{s.title}</h1>
      <p className="mt-4 text-lg leading-relaxed text-ink-soft">
        You've completed Sessions {from}–{to}. Let's see what you remember.
      </p>
      {s.intro && <p className="mt-6 font-serif text-[18px] leading-[1.65] text-ink-soft">{s.intro}</p>}
      <div className="mt-8 flex flex-wrap gap-3">
        <div className="min-w-28 rounded-2xl border border-line bg-card px-4 py-3">
          <p className="font-serif text-3xl font-semibold">{plan.reviewWordIds.length}</p>
          <p className="text-sm text-muted">words covered</p>
        </div>
        <div className="min-w-28 rounded-2xl border border-line bg-card px-4 py-3">
          <p className="font-serif text-3xl font-semibold">{questions}</p>
          <p className="text-sm text-muted">questions</p>
        </div>
      </div>
      <p className="mt-4 text-sm text-muted">No new words — only what you've already learned. Estimated time · {estimateMinutes(plan)}</p>
      <Button className="mt-10 w-full sm:w-auto sm:min-w-60" onClick={onStart}>
        Start review <Arrow />
      </Button>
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
