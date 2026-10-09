import { useEffect, useMemo, useState } from 'react';
import { content, distinctWordCount, type Root, type Word } from '../content';
import { WordDetail } from '../components/WordDetail';
import { ButtonLink, Eyebrow, Lock, cx } from '../components/ui';
import { currentSessionNumber, unlockedWordIds, useProgress } from '../state/progress';

type Selected = { kind: 'root'; id: string } | { kind: 'word'; id: string } | null;

/**
 * The Word Map: an etymological chart of everything reached so far.
 * Each root is set like a headword; its words hang beneath it on a family tree.
 * A word built on two roots is marked in both families. Nothing ahead of the
 * learner is ever named. See design/DESIGN_SYSTEM.md §4.
 */
export function VocabMap() {
  const progress = useProgress();
  const unlocked = useMemo(() => new Set(unlockedWordIds(progress)), [progress]);
  const reached = currentSessionNumber(progress);
  const [selected, setSelected] = useState<Selected>(null);

  // Roots grouped by the session that teaches them; only families with an unlocked member.
  // A session's roots appear once the learner has met that session's own words
  // (its roots often reach back to earlier words, which must not reveal it early).
  const sections = useMemo(() => {
    const shown = content.sessions.filter((s) => s.number < reached || s.wordIds.some((id) => unlocked.has(id)));
    const withFamilies = shown.map((s) => ({
      session: s,
      families: s.rootIds
        .map((id) => content.root(id))
        .map((root) => ({ root, members: root.wordIds.map((w) => content.word(w)).filter((w) => unlocked.has(w.id)) }))
        .filter((f) => f.members.length > 0),
    }));
    // A word is "loose" if none of the families shown so far contains it.
    const inShownFamily = new Set(withFamilies.flatMap((x) => x.families.flatMap((f) => f.members.map((w) => w.id))));
    return withFamilies
      .map((x) => ({ ...x, loose: x.session.wordIds.filter((id) => unlocked.has(id) && !inShownFamily.has(id)).map((id) => content.word(id)) }))
      .filter((x) => x.families.length || x.loose.length);
  }, [reached, unlocked]);

  // How many families each word belongs to (to mark words with two roots).
  const familyCount = useMemo(() => {
    const m = new Map<string, Root[]>();
    // Prefixes and suffixes (bi-, -ist) don't count: "two roots" means two real roots.
    const isAffix = (r: Root) => /^-|-$/.test(r.value.trim());
    for (const sec of sections)
      for (const f of sec.families) if (!isAffix(f.root)) for (const w of f.members) m.set(w.id, [...(m.get(w.id) ?? []), f.root]);
    return m;
  }, [sections]);

  // On phones the entry opens inline under its session; bring it into view.
  useEffect(() => {
    if (!selected || window.matchMedia('(min-width: 1024px)').matches) return;
    requestAnimationFrame(() => document.getElementById('map-entry')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
  }, [selected]);

  const wordCount = distinctWordCount([...unlocked]);
  // The furthest session the learner has actually met words from.
  const lastSession = Math.max(0, ...[...unlocked].map((id) => content.sessionOfWord(id).number));
  const rootCount = sections.reduce((n, s) => n + s.families.length, 0);

  if (!sections.length) {
    return (
      <div className="max-w-xl">
        <Eyebrow>
          <span className="mr-1.5 text-ink-soft">¶</span>Word map
        </Eyebrow>
        <h1 className="mt-4 font-display text-[44px] leading-tight">Your first words will appear here.</h1>
        <p className="mt-4 font-serif text-[18px] italic text-ink-soft">Begin Session 1 and the map starts to grow.</p>
        <ButtonLink to="/session/1" className="mt-9">
          Begin Session 1
        </ButtonLink>
      </div>
    );
  }

  return (
    <div className="grid gap-10 lg:grid-cols-12 lg:gap-0">
      <section className="lg:col-span-8 lg:pr-12">
        <Eyebrow>
          <span className="mr-1.5 text-ink-soft">¶</span>Word map
        </Eyebrow>
        <h1 className="mt-4 font-display text-[44px] leading-[1.02] sm:text-[60px]">An etymological chart</h1>
        <p className="mt-3 font-serif text-[18px] italic text-ink-soft">
          {wordCount} words · {rootCount} root {rootCount === 1 ? 'family' : 'families'} · {lastSession > 1 ? `Sessions 1–${lastSession}` : 'Session 1'}
        </p>

        <div className="mt-10 space-y-14">
          {sections.map(({ session, families, loose }) => (
            <section key={session.id} aria-labelledby={`map-${session.id}`}>
              <div className="flex items-baseline gap-3 border-b border-ink pb-2">
                <span className="font-mono text-[12px] text-muted">{String(session.number).padStart(2, '0')}</span>
                <h2 id={`map-${session.id}`} className="font-display text-[24px] leading-tight">
                  {session.title}
                </h2>
              </div>

              {families.length > 0 && (
                <div className="mt-8 grid gap-x-10 gap-y-10 sm:grid-cols-2 xl:grid-cols-3">
                  {families.map(({ root, members }) => (
                    <Family
                      key={root.id}
                      root={root}
                      members={members}
                      ahead={root.wordIds.filter((id) => !unlocked.has(id)).length}
                      reached={reached}
                      sessionId={session.id}
                      familyCount={familyCount}
                      selected={selected}
                      onSelect={setSelected}
                    />
                  ))}
                </div>
              )}

              {loose.length > 0 && (
                <div className="mt-7">
                  <Eyebrow>{families.length ? 'Not yet linked to a root' : 'The words'}</Eyebrow>
                  <p className="mt-3 font-serif text-[18px] leading-[2]">
                    {loose.map((w, i) => (
                      <span key={w.id}>
                        {i > 0 && <span className="text-muted"> · </span>}
                        <button
                          onClick={() => setSelected({ kind: 'word', id: w.id })}
                          aria-pressed={selected?.kind === 'word' && selected.id === w.id}
                          className={cx(
                            'underline decoration-line-strong decoration-1 underline-offset-4 transition-colors hover:decoration-accent',
                            selected?.kind === 'word' && selected.id === w.id && 'bg-accent-soft decoration-accent',
                          )}
                        >
                          {w.word}
                        </button>
                      </span>
                    ))}
                  </p>
                </div>
              )}

              {/* Phones: the selected entry opens inline under its session. */}
              {selected && inSession(selected, families, loose) && (
                <div id="map-entry" className="mt-6 scroll-mt-24 border-t border-line pt-5 lg:hidden">
                  <Entry selected={selected} reached={reached} unlocked={unlocked} onSelect={setSelected} />
                </div>
              )}
            </section>
          ))}
        </div>

        <p className="mt-14 flex items-center gap-2 font-serif text-[16px] italic text-muted">
          <Lock /> More families appear as you read on.
        </p>
      </section>

      {/* Desktop: the selected entry, in the margin. */}
      <aside className="hidden lg:col-span-4 lg:col-start-9 lg:block lg:border-l lg:border-line lg:pl-10">
        <div className="sticky top-24">
          {selected ? (
            <Entry selected={selected} reached={reached} unlocked={unlocked} onSelect={setSelected} />
          ) : (
            <div>
              <Eyebrow>How to read the chart</Eyebrow>
              <ul className="mt-4 space-y-3 font-serif text-[16px] leading-relaxed text-ink-soft">
                <li>Each root sits on top; the words built on it hang beneath.</li>
                <li>
                  <span className="text-accent">●</span> marks a word built on two roots — it appears in both families.
                </li>
                <li>Grey words were learned in an earlier session.</li>
                <li>Select a root or a word to read its entry here.</li>
              </ul>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

function inSession(sel: NonNullable<Selected>, families: { root: Root; members: Word[] }[], loose: Word[]) {
  if (sel.kind === 'root') return families.some((f) => f.root.id === sel.id);
  return families.some((f) => f.members.some((w) => w.id === sel.id)) || loose.some((w) => w.id === sel.id);
}

/** One root and its family, drawn as a small family tree. */
function Family({
  root,
  members,
  ahead,
  reached,
  sessionId,
  familyCount,
  selected,
  onSelect,
}: {
  root: Root;
  members: Word[];
  ahead: number;
  reached: number;
  sessionId: string;
  familyCount: Map<string, Root[]>;
  selected: Selected;
  onSelect: (s: Selected) => void;
}) {
  const rootSelected = selected?.kind === 'root' && selected.id === root.id;

  return (
    <figure aria-label={`${root.value}: ${root.meaning}`}>
      {/* The root, set like a headword. */}
      <button
        onClick={() => onSelect({ kind: 'root', id: root.id })}
        aria-pressed={rootSelected}
        className={cx('-ml-1.5 block px-1.5 py-0.5 text-left transition-colors', rootSelected ? 'bg-accent-soft' : 'hover:bg-ink/[0.03]')}
      >
        <span className="block font-display text-[32px] leading-none">{root.value}</span>
        <span className="mt-1 block font-serif text-[15px] italic text-accent">{root.meaning}</span>
      </button>

      {/* The family: a rule down from the root, every word branching off it as an equal. */}
      <ul className="ml-2 mt-3 border-l border-ink">
        {members.map((w) => {
          const earlier = w.sessionId !== sessionId && content.session(w.sessionId)!.number < reached;
          const twoRoots = (familyCount.get(w.id)?.length ?? 0) > 1;
          const isSel = selected?.kind === 'word' && selected.id === w.id;
          return (
            <li key={w.id} className="relative pl-5">
              <span className="absolute left-0 top-1/2 h-px w-3.5 bg-ink" aria-hidden />
              <button
                onClick={() => onSelect({ kind: 'word', id: w.id })}
                aria-pressed={isSel}
                className={cx(
                  'my-0.5 flex w-full items-baseline gap-1.5 px-1.5 py-1 text-left font-serif text-[16px] leading-snug transition-colors',
                  earlier ? 'text-muted' : 'text-ink',
                  isSel ? 'bg-accent-soft' : 'hover:bg-ink/[0.04]',
                )}
              >
                <span>{highlightRoot(w.word, root.value)}</span>
                {twoRoots && (
                  <span className="text-[9px] text-accent" aria-label="built on two roots">
                    ●
                  </span>
                )}
                {earlier && <span className="ml-auto font-mono text-[10px]">S{content.session(w.sessionId)!.number}</span>}
              </button>
            </li>
          );
        })}
        {ahead > 0 && (
          <li className="relative pl-5">
            <span className="absolute left-0 top-1/2 h-px w-3.5 border-t border-dashed border-line-strong" aria-hidden />
            <span className="block px-1.5 py-1 font-mono text-[11px] uppercase tracking-[0.08em] text-muted">+ {ahead} more ahead</span>
          </li>
        )}
      </ul>
    </figure>
  );
}

/** The margin entry for a selected root (its full reached family) or word. */
function Entry({
  selected,
  reached,
  unlocked,
  onSelect,
}: {
  selected: NonNullable<Selected>;
  reached: number;
  unlocked: Set<string>;
  onSelect: (s: Selected) => void;
}) {
  if (selected.kind === 'word') {
    const word = content.word(selected.id);
    const roots = content.roots().filter((r) => r.wordIds.includes(word.id) && content.session(r.sessionId)!.number <= reached);
    return (
      <div>
        <Eyebrow>The entry</Eyebrow>
        <WordDetail word={word} upto={reached} className="mt-3" />
        {roots.length > 0 && (
          <p className="mt-5 font-mono text-[11px] uppercase tracking-[0.08em] text-muted">
            In {roots.length === 1 ? 'the family of' : 'the families of'}{' '}
            {roots.map((r, i) => (
              <span key={r.id}>
                {i > 0 && ' · '}
                <button className="text-accent underline-offset-2 hover:underline" onClick={() => onSelect({ kind: 'root', id: r.id })}>
                  {r.value}
                </button>
              </span>
            ))}
          </p>
        )}
      </div>
    );
  }
  const root = content.root(selected.id);
  const members = root.wordIds.map((w) => content.word(w)).filter((w) => unlocked.has(w.id));
  return (
    <div>
      <Eyebrow>
        Root · {root.origin ?? 'origin'} · Session {content.session(root.sessionId)!.number}
      </Eyebrow>
      <p className="mt-3 font-display text-[40px] leading-none">{root.value}</p>
      <p className="mt-2 font-serif text-[19px] italic text-accent">{root.meaning}</p>
      {root.note && <p className="mt-4 font-serif text-[16px] leading-relaxed text-ink-soft">{root.note}</p>}
      <ul className="mt-5 border-t border-ink">
        {members.map((w) => (
          <li key={w.id}>
            <button
              onClick={() => onSelect({ kind: 'word', id: w.id })}
              className="flex w-full items-baseline justify-between gap-3 border-b border-line py-2.5 text-left transition-colors hover:bg-ink/[0.03]"
            >
              <span className="font-serif text-[17px]">{highlightRoot(w.word, root.value)}</span>
              <span className="truncate font-serif text-[14px] italic text-muted">{w.definition}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Set the root in rubric inside a word: ALTERcation. */
function highlightRoot(word: string, root: string) {
  const r = root.replace(/^-|-$/g, '').split(/[,\s(]/)[0].toLowerCase();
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
