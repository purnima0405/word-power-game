import { useMemo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { content, distinctWordCount } from '../content';
import { FolioStrip, PartProgress, Ribbon, SessionContents } from '../components/book';
import { Arrow, ButtonLink, Eyebrow, Lock, cx } from '../components/ui';
import { minutesLeftInPart, partAt, partsOf } from '../engine/parts';
import { SKILL_LABELS, skillProfile, weakSkills } from '../engine/skills';
import { planSession } from '../engine/steps';
import {
  completedSessionNumbers,
  currentSessionNumber,
  sessionStatus,
  unlockedWordIds,
  useProgress,
  weakWordIds,
} from '../state/progress';

/**
 * Home. One job: continue the book. Everything else is marginalia.
 * See design/DESIGN_SYSTEM.md §4.
 */
export function Home() {
  const progress = useProgress();
  const current = currentSessionNumber(progress);
  const session = content.sessionByNumber(current);
  const chapter = content.chapter(content.book.outline[current - 1].chapter);
  const run = session ? progress.runs[session.id] : undefined;
  const finished = !!session && !!progress.sessions[session.id]?.completed;
  const completed = completedSessionNumbers(progress);
  const firstVisit = completed.length === 0 && !run;

  // Where the learner is inside the session, in Parts (display only).
  const place = useMemo(() => {
    if (!session) return null;
    const plan = planSession(session, run?.seed ?? 0);
    const parts = partsOf(plan);
    const index = Math.min(run?.stepIndex ?? 0, plan.steps.length - 1);
    const part = partAt(parts, index)!;
    // The last word reached, for "You stopped at …".
    let wordId: string | undefined;
    for (let i = index; i >= 0 && !wordId; i--) {
      const s = plan.steps[i];
      if ('wordId' in s && s.wordId) wordId = s.wordId;
    }
    const wordNo = wordId ? plan.discoveryOrder.indexOf(wordId) : -1;
    return { plan, parts, index, part, minutes: minutesLeftInPart(plan, part, index), wordId, wordNo };
  }, [session, run]);

  const kind = content.book.outline[current - 1].kind;
  const verb = run ? 'Continue' : 'Begin';

  return (
    <div className="grid gap-12 lg:grid-cols-12 lg:gap-0">
      {/* ——— The one primary action ——— */}
      <section className="lg:col-span-7 lg:pr-14" aria-labelledby="continue-heading">
        <Eyebrow>
          Chapter {chapter?.number} · {chapter?.title}
        </Eyebrow>

        <div className="mt-5 flex items-start gap-4 sm:gap-5">
          <Ribbon className="mt-2 h-[34px] w-[14px] sm:mt-4 sm:h-[44px] sm:w-[18px]" />
          <div className="min-w-0">
            <h1 id="continue-heading" className="font-display text-[64px] leading-[0.95] tracking-[-0.01em] sm:text-[96px]">
              Session {current}
            </h1>
            <p className="mt-3 font-serif text-[19px] italic text-ink-soft sm:text-[24px]">
              {session ? (kind === 'test' ? `Comprehensive Review · ${session.title}` : session.title) : chapter?.title}
            </p>
          </div>
        </div>

        <div className="mt-8 sm:ml-[38px] sm:max-w-[560px]">
          {session && !finished && place ? (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <Eyebrow className="text-ink-soft">
                  Part {place.part.number} of {place.parts.length} · {place.part.title}
                </Eyebrow>
                <Eyebrow>~{place.minutes} min left in this part</Eyebrow>
              </div>
              <PartProgress parts={place.parts} index={run ? place.index : 0} className="mt-3" />

              <ButtonLink to={`/session/${current}`} className="mt-9 h-[60px] w-full px-9 text-[17px] sm:w-auto">
                {verb} Session {current} <Arrow />
              </ButtonLink>

              <p className="mt-4 text-[14px] text-muted">
                {run && place.wordId ? (
                  <>
                    You stopped at <i className="font-serif text-[15px] text-ink-soft">{content.word(place.wordId).word}</i>
                    {place.wordNo >= 0 && ` · Word ${place.wordNo + 1} of ${place.plan.discoveryOrder.length}`}
                  </>
                ) : firstVisit ? (
                  'Each session follows the book: the ideas, the words, their roots, then practice. Stop at the end of any part — your place is kept.'
                ) : (
                  `${place.parts.length} parts · about ${Math.round(place.parts.reduce((t, p) => t + p.seconds, 0) / 60)} minutes in all`
                )}
              </p>
              <div className="mt-14 hidden lg:block">
                <SessionContents parts={place.parts} index={run ? place.index : 0} />
              </div>
            </>
          ) : (
            <Closing finished={finished} current={current} />
          )}
        </div>
      </section>

      {/* ——— Marginalia ——— */}
      <aside className="grid grid-cols-2 border-t border-ink lg:col-span-4 lg:col-start-9 lg:block lg:border-l lg:border-t-0 lg:border-line lg:pl-10">
        <Margin label="Your place in the book" side="full">
          <p className="font-display text-[34px] leading-none">
            {completed.length} <span className="font-serif text-[18px] text-muted">of {content.totalSessions} sessions</span>
          </p>
          <FolioStrip progress={progress} current={current} className="mt-4" />
        </Margin>
        <ChapterNote current={current} />
        <ReviewNote />
        <MapNote />
        <QuickPlayNote completed={completed} />
      </aside>
    </div>
  );
}

function Closing({ finished, current }: { finished: boolean; current: number }) {
  return (
    <div className="border-l-2 border-accent py-1 pl-5">
      <p className="font-serif text-[19px] italic text-ink-soft">
        {finished
          ? 'You have reached the end of every imported session.'
          : `Session ${current} is unlocked, but its content hasn't been imported yet.`}
      </p>
    </div>
  );
}

/** A marginal note. On phones the notes sit in a ruled 2-column grid (`side`); on desktop they stack in the margin. */
function Margin({
  label,
  mark,
  children,
  side,
  to,
}: {
  label: string;
  mark?: string;
  children: ReactNode;
  side: 'full' | 'wide' | 'left' | 'right';
  to?: string;
}) {
  const body = (
    <>
      <Eyebrow>
        {mark && <span className="mr-1.5 text-ink-soft">{mark}</span>}
        {label}
      </Eyebrow>
      <div className="mt-2.5">{children}</div>
    </>
  );
  const cls = cx(
    'block border-b border-line py-6 lg:border-r-0 lg:px-0 lg:py-7',
    side === 'full' && 'col-span-2 lg:pt-0',
    side === 'wide' && 'col-span-2 lg:border-b-0',
    side === 'left' && 'border-r pr-4',
    side === 'right' && 'pl-4',
  );
  return to ? (
    <Link to={to} className={cx(cls, 'group transition-colors hover:bg-ink/[0.02]')}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

function QuietLink({ children }: { children: ReactNode }) {
  return (
    <span className="mt-3 inline-flex items-center gap-1.5 font-sans text-[14px] font-semibold text-accent">
      {children} <Arrow className="transition group-hover:translate-x-0.5" />
    </span>
  );
}

/** The sessions of the chapter being read, as the book groups them. */
function ChapterNote({ current }: { current: number }) {
  const progress = useProgress();
  const chapter = content.chapter(content.book.outline[current - 1].chapter);
  if (!chapter) return null;
  return (
    <Margin label="In this chapter" side="full">
      <ol className="border-t border-line" aria-label={`Chapter ${chapter.number} sessions`}>
        {chapter.sessionNumbers.map((n) => {
          const status = sessionStatus(progress, n);
          const s = content.sessionByNumber(n);
          const playable = !!s && (status === 'completed' || status === 'current');
          const body = (
            <>
              <span className={cx('w-6 shrink-0 font-mono text-[12px]', n === current ? 'text-accent' : 'text-muted')}>{String(n).padStart(2, '0')}</span>
              <span className={cx('min-w-0 flex-1 font-serif text-[16px] leading-snug', !playable && 'text-muted', n === current && 'italic')}>
                {s?.title ?? `Session ${n}`}
              </span>
              {status === 'completed' ? (
                <span aria-label="finished" className="text-ink">
                  ✓
                </span>
              ) : n === current ? (
                <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-accent">now</span>
              ) : (
                <Lock className="shrink-0 text-muted" />
              )}
            </>
          );
          const row = 'flex items-baseline gap-3 border-b border-line py-2.5';
          return (
            <li key={n}>
              {playable ? (
                <Link to={`/session/${n}`} aria-current={n === current ? 'step' : undefined} className={cx(row, 'transition-colors hover:bg-ink/[0.03]')}>
                  {body}
                </Link>
              ) : (
                <div className={row} aria-disabled>
                  {body}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <Link to="/learn" className="mt-3 inline-flex items-center gap-1.5 font-sans text-[14px] font-semibold text-accent">
        All {content.totalSessions} sessions <Arrow />
      </Link>
    </Margin>
  );
}

function ReviewNote() {
  const progress = useProgress();
  const weak = weakWordIds(progress);
  const focus = weakSkills(skillProfile(progress))[0];
  const names = weak.slice(0, 2).map((id) => content.word(id).word);
  return (
    <Margin label="Review" mark="†" to="/review" side="left">
      {weak.length ? (
        <p className="font-serif text-[18px] leading-snug lg:text-[20px]">
          <i>{names.join(', ')}</i>
          {weak.length > 2 && <span className="text-muted"> +{weak.length - 2}</span>} {weak.length === 1 ? 'needs' : 'need'} another look.
        </p>
      ) : focus ? (
        <p className="font-serif text-[18px] leading-snug lg:text-[20px]">Strengthen your {SKILL_LABELS[focus].name.toLowerCase()}.</p>
      ) : (
        <p className="font-serif text-[18px] leading-snug text-ink-soft lg:text-[20px]">Nothing to review yet.</p>
      )}
      {focus && <p className="mt-1.5 text-[13px] text-muted">Focus: {SKILL_LABELS[focus].describes}.</p>}
      {(weak.length > 0 || focus) && <QuietLink>Begin review</QuietLink>}
    </Margin>
  );
}

function QuickPlayNote({ completed }: { completed: number[] }) {
  return (
    <Margin label="Quick Play" mark="§" to="/play" side="wide">
      <p className="font-serif text-[18px] leading-snug lg:text-[20px]">
        {completed.length ? (
          <>
            Ten questions from Session{completed.length > 1 ? 's' : ''} {completed.length > 1 ? `${completed[0]}–${completed[completed.length - 1]}` : completed[0]}.
          </>
        ) : (
          <span className="text-ink-soft">Opens after Session 1.</span>
        )}
      </p>
      {completed.length > 0 && <QuietLink>Play</QuietLink>}
    </Margin>
  );
}

function MapNote() {
  const progress = useProgress();
  const unlocked = unlockedWordIds(progress);
  const set = new Set(unlocked);
  // Only root families the learner has actually met: roots taught in sessions they've reached
  // and whose own words (from that session) are unlocked.
  const families = content.sessions
    .flatMap((s) => s.rootIds.map((r) => [s, r] as const))
    .filter(([s, r]) => content.root(r).wordIds.some((w) => set.has(w) && content.word(w).sessionId === s.id)).length;
  const count = distinctWordCount(unlocked);
  return (
    <Margin label="Word map" mark="¶" to="/map" side="right">
      <p className="font-serif text-[18px] leading-snug lg:text-[20px]">
        {count ? (
          <>
            {count} word{count === 1 ? '' : 's'} · {families} root {families === 1 ? 'family' : 'families'}
          </>
        ) : (
          <span className="text-ink-soft">Your first words will appear here.</span>
        )}
      </p>
      {count > 0 && <QuietLink>Open the map</QuietLink>}
    </Margin>
  );
}

export const rangeLabel = (nums: number[]) =>
  nums.length === 0 ? '' : nums.length === 1 ? `${nums[0]}` : `${nums[0]}–${nums[nums.length - 1]}`;
