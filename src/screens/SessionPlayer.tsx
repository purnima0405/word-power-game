import { useEffect, useMemo, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { content, type Session } from '../content';
import { FamilyTree } from '../components/FamilyTree';
import { QuestionView } from '../components/questions';
import { Arrow, Button, ButtonLink, Card, Eyebrow, Lock, ProgressBar, SpeakButton, cx } from '../components/ui';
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
  if (!run || !plan) return null;

  const index = Math.min(run.stepIndex, plan.steps.length - 1);
  const step = plan.steps[index];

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
    <div className="min-h-dvh bg-paper">
      <PlayerHeader plan={plan} index={index} />
      <main className="mx-auto max-w-2xl px-4 pb-24 pt-6 sm:px-6 sm:pt-10">
        <div key={step.key} className="animate-rise">
          <StepView step={step} plan={plan} onNext={advance} />
        </div>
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

const PHASES = ['Discover', 'Roots', 'Practice', 'Recall', 'Review', 'Challenge'] as const;

function PlayerHeader({ plan, index }: { plan: SessionPlan; index: number }) {
  const step = plan.steps[index];
  const phases = PHASES.filter((p) => plan.steps.some((s) => s.phase === p));
  return (
    <header className="sticky top-0 z-20 border-b border-line/70 bg-paper/90 backdrop-blur-md">
      <div className="mx-auto max-w-2xl px-4 pb-3 pt-3 sm:px-6">
        <div className="flex items-center gap-3">
          <Link
            to="/"
            aria-label="Leave session (progress is saved)"
            title="Leave — your progress is saved"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-card text-muted shadow-[0_1px_0_rgba(0,0,0,0.02)] transition hover:border-line-strong hover:text-ink active:scale-95"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </Link>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] font-medium uppercase tracking-[0.12em] text-muted">
              Session {plan.session.number} of {content.totalSessions}
              <span className="text-muted/70"> · {content.book.title}</span>
            </p>
            <p className="truncate text-sm font-semibold">{positionLabel(plan, index)}</p>
          </div>
          <span className="text-xs tabular-nums text-muted">{Math.round((index / (plan.steps.length - 1)) * 100)}%</span>
        </div>
        <ProgressBar value={index / (plan.steps.length - 1)} size="sm" className="mt-2.5" label="Session progress" />
        <ol className="mt-2 hidden gap-4 text-[11px] font-medium sm:flex" aria-label="Session stages">
          {phases.map((p) => (
            <li key={p} className={cx(p === step.phase ? 'text-accent' : 'text-muted/70')} aria-current={p === step.phase ? 'step' : undefined}>
              {p}
            </li>
          ))}
        </ol>
      </div>
    </header>
  );
}

// ---- Steps ---------------------------------------------------------------------------

function StepView({ step, plan, onNext }: { step: Step; plan: SessionPlan; onNext: (a?: AnswerRecord) => void }) {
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
      return (
        <div>
          <Eyebrow>
            {word.revisitOf
              ? `Revisited · first met in Session ${content.sessionOfWord(word.revisitOf).number}`
              : root
                ? `Built on ${root.value.toUpperCase()} · ${root.meaning}`
                : 'The word'}
          </Eyebrow>
          <div className="mt-4 flex items-center gap-2">
            <h2 className="animate-pop font-serif text-5xl font-semibold tracking-tight sm:text-6xl">{word.word}</h2>
            <SpeakButton text={word.word} />
          </div>
          <p className="mt-2 text-[15px] text-muted">
            {word.pronunciation}
            {word.partOfSpeech && <em className="ml-2">{word.partOfSpeech}</em>}
          </p>
          <Card className="mt-7 border-accent/15 bg-accent-soft/50">
            <p className="text-lg font-medium leading-relaxed text-ink">{word.definition}</p>
          </Card>
          {word.explanation && <p className="mt-6 text-[16px] leading-relaxed text-ink-soft">{word.explanation}</p>}
          {word.examples.map((e) => (
            <blockquote key={e} className="mt-4 border-l-2 border-accent/30 pl-4 font-serif text-[17px] italic leading-relaxed text-ink-soft">
              {e}
            </blockquote>
          ))}
          <Button className="mt-9 w-full sm:w-auto sm:min-w-52" onClick={() => onNext()}>
            Got it
          </Button>
        </div>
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
            <p className="mb-5 inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-3 py-1 text-[12px] text-muted">
              <BookIcon /> {step.source}
            </p>
          )}
          <QuestionView question={step.question} onComplete={onNext} />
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
