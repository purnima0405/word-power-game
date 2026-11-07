import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { content, type Root } from '../content';
import { Drill } from '../components/Drill';
import { FamilyTree, highlightRoot } from '../components/FamilyTree';
import { Arrow, Button, ButtonLink, Eyebrow, Lock, cx, levelColor } from '../components/ui';
import { masteryLevel } from '../config/mastery';
import { localDay } from '../engine/calendar';
import { createRng, newSeed } from '../engine/rng';
import { ROOT_FILTERS, combinesWith, type AvailableRoot, filterRoots, isAffix, isRootFilter, isSuffix, matchesFilter, matchesSearch, rootOfTheDay, rootStudyQuestions } from '../engine/roots';
import { availableRoots, currentSessionNumber, progressStore, unlockedWordIds, useProgress } from '../state/progress';
import { readRememberedRoot, rememberRoot } from '../state/rootOfTheDay';

/** "Greek root", "Suffix", "Prefix" — from the book's origin, else from the spelling alone. */
const kindOf = (r: Root) => (r.origin ? `${r.origin} root` : isSuffix(r) ? 'Suffix' : isAffix(r) ? 'Prefix' : 'Root');
const textLink = 'inline-flex items-center gap-1.5 font-sans text-[0.875rem] font-semibold text-accent hover:underline';

/**
 * The roots index: every root the learner has reached, in the order the book teaches them,
 * with search, origin filters and a Root of the Day. Nothing from a session ahead is named.
 * Search and filter live in the URL, so coming back from a root keeps them.
 */
export function RootsIndex() {
  const progress = useProgress();
  const available = useMemo(() => availableRoots(progress), [progress]);
  const reached = currentSessionNumber(progress);
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const origin = params.get('origin');
  const filter = isRootFilter(origin) ? origin : 'all';
  const setParam = (key: string, value: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );
  // Root of the Day holds for the whole local day; it is remembered once shown.
  const now = new Date();
  const today = rootOfTheDay(available, now, readRememberedRoot());
  const todayId = today?.root.id;
  const day = localDay(now);
  useEffect(() => {
    if (todayId) rememberRoot({ day, rootId: todayId });
  }, [day, todayId]);

  if (!available.length) {
    const next = content.sessionByNumber(reached);
    return (
      <div className="max-w-xl">
        <Breadcrumb />
        <h1 className="mt-4 font-display text-[2.75rem] leading-tight">Your first roots will appear here.</h1>
        <p className="mt-4 font-serif text-[1.125rem] italic text-ink-soft">Each root joins the index once you reach the session that teaches it.</p>
        {next && (
          <ButtonLink to={`/session/${reached}`} className="mt-9">
            {progress.runs[next.id] ? 'Continue' : 'Begin'} Session {reached} <Arrow />
          </ButtonLink>
        )}
      </div>
    );
  }

  const shown = filterRoots(available, query, filter);
  const ahead = content.roots().length - available.length;

  return (
    <div>
      <Breadcrumb />
      <h1 className="mt-4 font-display text-[2.75rem] leading-[1.02] sm:text-[3.75rem]">The roots</h1>
      <p className="mt-3 max-w-[60ch] font-serif text-[1.125rem] italic text-ink-soft">
        {available.length} {available.length === 1 ? 'root' : 'roots'} reached so far, in the order the book teaches them. Open one to see its family.
      </p>

      {today && <RootOfTheDay root={today.root} family={today.family} />}

      <div className="mt-10 flex flex-wrap items-end gap-x-8 gap-y-4 border-b border-ink pb-4">
        <div role="search" className="flex min-w-0 flex-[1_1_240px] items-center gap-2 border-b border-line-strong focus-within:border-accent">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.25" className="shrink-0 text-muted" aria-hidden>
            <circle cx="11" cy="11" r="6.5" />
            <path d="M16 16l4.5 4.5" />
          </svg>
          <label htmlFor="root-search" className="sr-only">
            Search roots
          </label>
          <input
            id="root-search"
            type="search"
            value={query}
            onChange={(e) => setParam('q', e.target.value)}
            placeholder="Search a root or its meaning — try “hand”"
            className="h-10 w-full min-w-0 bg-transparent font-serif text-[1.0625rem] text-ink placeholder:text-muted focus:outline-none"
          />
        </div>
        <div role="group" aria-label="Filter by origin" className="flex flex-wrap gap-2">
          {ROOT_FILTERS.map((f) => {
            const count = available.filter(({ root }) => matchesFilter(root, f.id) && matchesSearch(root, query)).length;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => setParam('origin', f.id === 'all' ? '' : f.id)}
                className={cx(
                  'inline-flex min-h-9 items-center gap-1.5 rounded-[2px] border px-3 font-mono text-[0.75rem] transition-colors',
                  filter === f.id ? 'border-ink bg-ink text-paper' : 'border-line-strong text-ink-soft hover:border-ink',
                )}
              >
                {f.label} <span className={filter === f.id ? 'text-paper/70' : 'text-muted'}>{count}</span>
              </button>
            );
          })}
        </div>
      </div>
      <p role="status" className="mt-3 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">
        {shown.length === available.length ? `${shown.length} ${shown.length === 1 ? 'root' : 'roots'}` : `${shown.length} of ${available.length} roots`}
      </p>

      {shown.length ? (
        <ul className="mt-2 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map(({ root, family }) => (
            <li key={root.id} className="min-w-0 border-b border-line">
              <Link to={`/learn/roots/${root.id}`} className="group block px-0.5 pb-4 pt-5">
                <span className="block break-words font-display text-[1.875rem] leading-none transition-colors group-hover:text-accent">{root.value}</span>
                <span className="mt-1.5 block font-serif text-[1.0625rem] italic text-ink-soft">{root.meaning}</span>
                <span className="mt-2 flex flex-wrap items-center gap-x-2 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">
                  <span>{kindOf(root)}</span>
                  <span>· Session {content.sessionNumber(root)}</span>
                  <span>
                    · {family.length} {family.length === 1 ? 'word' : 'words'}
                  </span>
                  {content.sessionNumber(root) === reached && <span className="text-accent">· new</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="py-10">
          <p className="font-serif text-[1.125rem] italic text-ink-soft">
            No roots match{query.trim() ? ` “${query.trim()}”` : ''}
            {filter !== 'all' ? ` among ${ROOT_FILTERS.find((f) => f.id === filter)!.label.toLowerCase()}` : ''} yet.
          </p>
          <Button variant="secondary" className="mt-5" onClick={() => setParams({}, { replace: true })}>
            Show all roots
          </Button>
        </div>
      )}

      {ahead > 0 && (
        <p className="mt-12 flex items-center gap-2 font-serif text-[1rem] italic text-muted">
          <Lock /> {ahead} more {ahead === 1 ? 'root is' : 'roots are'} taught in the sessions ahead. They join the index as you reach them.
        </p>
      )}
    </div>
  );
}

function Breadcrumb() {
  return (
    <Eyebrow>
      <Link to="/learn" className="hover:text-ink">
        Contents
      </Link>
      <span aria-hidden> · </span>The roots
    </Eyebrow>
  );
}

function RootOfTheDay({ root, family }: AvailableRoot) {
  return (
    <section aria-labelledby="root-of-the-day" className="mt-10 grid gap-8 border-y-[3px] border-double border-ink py-8 lg:grid-cols-12 lg:gap-0">
      <div className="min-w-0 lg:col-span-7 lg:pr-12">
        <Eyebrow>
          <span id="root-of-the-day">Root of the day</span>
        </Eyebrow>
        <p className="mt-3 break-words font-display text-[3.5rem] leading-none sm:text-[4.5rem]">{root.value}</p>
        <p className="mt-2 font-serif text-[1.375rem] italic text-accent">
          {root.meaning}
          {root.origin && <span className="ml-3 text-[1rem] not-italic text-muted">{root.origin}</span>}
        </p>
        <p className="mt-4 max-w-[56ch] font-serif text-[1.0625rem] leading-relaxed text-ink-soft">
          {root.note ?? `${family.length} of the words you have met ${family.length === 1 ? 'is' : 'are'} built on ${root.value}.`}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <ButtonLink to={`/learn/roots/${root.id}/study`}>
            Study this family <Arrow />
          </ButtonLink>
          <ButtonLink to={`/learn/roots/${root.id}`} variant="ghost">
            Open the entry
          </ButtonLink>
        </div>
      </div>
      <div className="min-w-0 lg:col-span-5 lg:border-l lg:border-line lg:pl-10">
        <Eyebrow>The family so far</Eyebrow>
        <ul className="mt-3 border-t border-ink">
          {family.slice(0, 8).map((w) => (
            <li key={w.id} className="flex items-baseline gap-3 border-b border-line py-2">
              <span className="shrink-0 font-serif text-[1.0625rem]">{highlightRoot(w.word, root.value)}</span>
              <span className="min-w-0 truncate font-serif text-[0.875rem] italic text-muted">{w.definition}</span>
            </li>
          ))}
        </ul>
        {family.length > 8 && <p className="mt-2 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">+ {family.length - 8} more in the entry</p>}
      </div>
    </section>
  );
}

/**
 * One root's entry: what the book says about it, its family so far as a tree, the reached roots
 * it combines with, and the ways on — study, the Word Map, the learner's record.
 * A root that is unknown or not yet reached is never named: the page returns to the index.
 */
export function RootEntry() {
  const { id } = useParams();
  const progress = useProgress();
  const available = useMemo(() => availableRoots(progress), [progress]);
  const availableIds = useMemo(() => new Set(available.map((r) => r.root.id)), [available]);
  const unlocked = useMemo(() => new Set(unlockedWordIds(progress)), [progress]);
  const entry = available.find((r) => r.root.id === id);
  if (!entry) return <Navigate to="/learn/roots" replace />;

  const { root, family } = entry;
  const reached = currentSessionNumber(progress);
  const ahead = root.wordIds.length - family.length;
  const combines = combinesWith(root.id, family, available);
  const marked = family.filter((w) => progress.words[w.id]?.weak).length;

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-ink pb-2.5">
        <Link to="/learn/roots" className={textLink}>
          <span aria-hidden>←</span> The roots
        </Link>
        <span className="font-serif text-[0.9375rem] italic text-ink-soft">
          {kindOf(root)} · taught in Session {content.sessionNumber(root)}
        </span>
      </div>

      <div className="mt-8 grid gap-12 lg:grid-cols-12 lg:gap-0">
        <section className="min-w-0 lg:col-span-7 lg:pr-14">
          <h1 className="break-words font-display text-[4rem] leading-none sm:text-[5.5rem]">{root.value}</h1>
          <p className="mt-3 font-serif text-[1.5rem] italic text-accent">
            {root.meaning}
            {root.origin && <span className="ml-3 text-[1rem] not-italic text-muted">{root.origin}</span>}
          </p>
          {root.note && <p className="mt-5 max-w-[60ch] font-serif text-[1.125rem] leading-relaxed text-ink-soft">{root.note}</p>}

          <div className="mt-10">
            <Eyebrow>The family</Eyebrow>
            {family.length ? (
              <div className="mt-3">
                <FamilyTree key={root.id} root={root} upto={reached} visibleWordIds={unlocked} rootIds={availableIds} showRoot={false} />
              </div>
            ) : (
              <p className="mt-3 font-serif text-[1.0625rem] italic text-ink-soft">
                {root.wordIds.length ? 'Its words come in the sessions ahead.' : 'The book lists no words built on this root.'}
              </p>
            )}
            {family.length > 0 && ahead > 0 && (
              <p className="mt-3 flex items-center gap-2 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">
                <Lock /> + {ahead} more in the sessions ahead
              </p>
            )}
          </div>

          <div className="mt-10 flex flex-wrap gap-3">
            {family.length ? (
              <>
                <ButtonLink to={`/learn/roots/${root.id}/study`}>
                  Study this family <Arrow />
                </ButtonLink>
                <ButtonLink to={`/map?root=${encodeURIComponent(root.id)}`} variant="ghost">
                  See it on the Word Map
                </ButtonLink>
              </>
            ) : (
              <>
                <Button disabled aria-describedby="no-study">
                  Study this family
                </Button>
                <p id="no-study" className="w-full font-serif text-[0.9375rem] italic text-muted">
                  There is nothing to study until you have met a word built on {root.value}.
                </p>
              </>
            )}
          </div>
        </section>

        <aside className="border-t border-ink pt-6 lg:col-span-4 lg:col-start-9 lg:border-l lg:border-t-0 lg:border-line lg:pl-10 lg:pt-0">
          <Eyebrow>Combines with</Eyebrow>
          {combines.length ? (
            <ul className="mt-2 border-t border-line">
              {combines.map(({ other, shared }) => (
                <li key={other.id} className="border-b border-line py-2.5">
                  <Link to={`/learn/roots/${other.id}`} className="font-serif text-[1.125rem] text-accent underline-offset-2 hover:underline">
                    {other.value}
                  </Link>{' '}
                  <span className="font-serif text-[0.875rem] italic text-muted">{other.meaning}</span>
                  <span className="block font-serif text-[0.875rem] text-ink-soft">in {shared.map((w) => w.word).join(', ')}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 font-serif text-[1rem] italic text-muted">Stands alone, so far.</p>
          )}

          <Eyebrow className="mt-8">Your record</Eyebrow>
          <p className="mt-2 font-serif text-[1.125rem]">
            {family.length} {family.length === 1 ? 'word' : 'words'} met · {marked} marked for review
          </p>
          {marked > 0 && (
            <Link to="/review" className={cx(textLink, 'mt-2')}>
              Review marked words <Arrow />
            </Link>
          )}
        </aside>
      </div>
    </div>
  );
}

/**
 * Studying one root's family with the shared drill: the same questions, answer checking and
 * word progress as Quick Play. It never touches session results, runs or the learner's place in
 * the book; the level shown is for this study only.
 */
export function RootStudy() {
  const { id = '' } = useParams();
  // A study is fixed once begun: saving answers must not reshuffle its questions.
  const build = () => {
    const p = progressStore.get();
    const pool = unlockedWordIds(p).map((w) => content.word(w));
    return rootStudyQuestions(id, availableRoots(p), pool, createRng(newSeed()));
  };
  const [run, setRun] = useState(() => ({ n: 0, questions: build() }));

  if (!run.questions.length) {
    const reached = availableRoots(progressStore.get()).some((r) => r.root.id === id);
    return <Navigate to={reached ? `/learn/roots/${id}` : '/learn/roots'} replace />;
  }
  const root = content.root(id);
  return (
    <Drill
      key={run.n}
      title="Study"
      context={`The ${root.value} family · only words you have reached`}
      questions={run.questions}
      restartLabel="Study again"
      exit={{ to: `/learn/roots/${root.id}`, label: `Back to ${root.value}` }}
      summary={({ correct, total }) => <StudyLevel percent={Math.round((correct / Math.max(1, total)) * 100)} />}
      onRestart={() => setRun((r) => ({ n: r.n + 1, questions: build() }))}
    />
  );
}

function StudyLevel({ percent }: { percent: number }) {
  const level = masteryLevel(percent);
  return (
    <p className="mt-5 font-serif text-[1.0625rem] text-ink-soft">
      <span className={cx('text-[1.375rem] italic', levelColor(level.id))}>{level.label}</span>
      <span className="text-muted"> · {percent}% in this study. Your place in the book is unchanged.</span>
    </p>
  );
}
