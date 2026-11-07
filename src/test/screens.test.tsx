import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../App';
import { content } from '../content';
import { partFigures, partsOf } from '../engine/parts';
import { scoreSession, type AnswerRecord, type SessionResult } from '../engine/scoring';
import { planSession } from '../engine/steps';
import { Checkpoint } from '../screens/SessionPlayer';
import { missedReason, reviewOutcome, reviewPlan } from '../screens/Review';
import { completeSession, progressStore, recordWordResult, type Progress } from '../state/progress';
import { settingsStore } from '../state/settings';
import { markWelcomeSeen } from '../state/welcome';

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  );
const tally = (correct: number, total: number) => ({ correct, total });
/** A lesson result with the given skill tallies; everything else is plausible filler. */
const lessonResult = (over: Partial<SessionResult> = {}): SessionResult => ({
  kind: 'lesson',
  wordsLearned: 10,
  totalWords: 10,
  rootsUnderstood: 0,
  totalRoots: 0,
  meaning: tally(9, 10),
  practice: tally(8, 10),
  recall: tally(2, 10),
  challenge: tally(9, 10),
  mastery: 70,
  weakWordIds: [],
  ...over,
});
const finish = (...ids: string[]) => ids.forEach((id) => completeSession(id, lessonResult()));

beforeEach(() => {
  progressStore.reset();
  settingsStore.reset();
});

describe('Home · in this chapter', () => {
  it('lists the current chapter’s sessions from the book, linking only those that can be opened', () => {
    markWelcomeSeen();
    renderAt('/');
    const list = screen.getByRole('list', { name: 'Chapter 3 sessions' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows.map((r) => r.textContent)).toEqual(
      content.book.chapters.find((c) => c.number === 3)!.sessionNumbers.map((n) => expect.stringContaining(content.sessionByNumber(n)!.title)),
    );
    const links = within(list).getAllByRole('link');
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute('href', '/session/1');
    expect(links[0]).toHaveAttribute('aria-current', 'step');
    expect(screen.getByRole('link', { name: /All 47 sessions/ })).toHaveAttribute('href', '/learn');
  });

  it('marks finished sessions and moves "now" along', () => {
    finish('s01');
    renderAt('/');
    const list = screen.getByRole('list', { name: 'Chapter 3 sessions' });
    expect(within(list).getByLabelText('finished').closest('a')).toHaveAttribute('href', '/session/1');
    expect(within(list).getByRole('link', { current: 'step' })).toHaveAttribute('href', '/session/2');
  });

  it('follows the learner into the next chapter', () => {
    finish('s01', 's02', 's03');
    renderAt('/');
    const list = screen.getByRole('list', { name: 'Chapter 4 sessions' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(content.book.chapters.find((c) => c.number === 4)!.sessionNumbers.length);
  });
});

describe('Contents · key and rows', () => {
  it('has a key naming each mark the rows use', () => {
    renderAt('/learn');
    const key = screen.getByRole('list', { name: 'Key' });
    expect(within(key).getAllByRole('listitem').map((li) => li.textContent?.trim())).toEqual([
      '✓Finished',
      'Reading now',
      '§Comprehensive test',
      'Not yet reached',
    ]);
  });

  it('marks exactly the book’s comprehensive tests with §', () => {
    renderAt('/learn');
    const marked = screen.getAllByText('Comprehensive Review', { selector: 'span' }).map((el) => el.closest('li')!.textContent!.slice(0, 2));
    const tests = content.book.outline.filter((o) => o.kind === 'test').map((o) => String(o.number).padStart(2, '0'));
    expect(marked).toEqual(tests);
    for (const el of screen.getAllByText('Comprehensive Review', { selector: 'span' })) expect(el).toHaveTextContent('§ Comprehensive Review');
  });

  it('gives each unfinished session the number of words the book lists for it, and none for sessions without words', () => {
    finish('s01');
    renderAt('/learn');
    const rowOf = (n: number) =>
      screen
        .getAllByRole('listitem')
        .find((li) => li.textContent?.startsWith(String(n).padStart(2, '0')) && li.closest('ol')?.previousElementSibling?.tagName === 'H2')!;
    for (const s of content.sessions) {
      const row = rowOf(s.number);
      if (s.number === 1) expect(row).not.toHaveTextContent(/\d+ words/); // finished: its result is shown instead
      else if (s.wordIds.length) expect(row).toHaveTextContent(`${s.wordIds.length} words`);
      else expect(row).not.toHaveTextContent(/\d+ words/);
    }
  });
});

describe('checkpoint figures', () => {
  const plan = planSession(content.sessionByNumber(1)!, 1);
  const parts = partsOf(plan);
  // Part 2 ("Using the words") is the first with questions.
  const part = parts[1];
  const questions = plan.steps.slice(part.start, part.end).filter((s) => s.type === 'question');

  it('counts only the part’s own saved answers', () => {
    const answers: Record<string, AnswerRecord> = {
      [questions[0].key]: { correct: true, missedWordIds: [] },
      [questions[1].key]: { correct: false, missedWordIds: ['egoist'] },
      [questions[2].key]: { correct: false, missedWordIds: ['egoist', 'altruist'] },
      // From another part: never counted here.
      [plan.steps[parts[2].start + 1].key]: { correct: false, missedWordIds: ['introvert'] },
    };
    expect(partFigures(plan, part, answers)).toEqual({ wordIds: [], answered: 3, rightFirstTime: 1, toReview: ['egoist', 'altruist'] });
  });

  it('lists the words a part introduced, in order', () => {
    const words = plan.steps.slice(parts[0].start, parts[0].end).flatMap((s) => (s.type === 'word' ? [s.wordId] : []));
    expect(partFigures(plan, parts[0], {}).wordIds).toEqual(words);
    expect(partFigures(plan, parts[0], {}).answered).toBe(0);
  });

  it('shows the figures at the end of a part', () => {
    const answers = Object.fromEntries(questions.map((q, i) => [q.key, i === 0 ? { correct: false, missedWordIds: ['egoist'] } : { correct: true, missedWordIds: [] }]));
    render(
      <MemoryRouter>
        <Checkpoint plan={plan} parts={parts} next={parts[2]} answers={answers} onReadOn={() => {}} onStop={() => {}} />
      </MemoryRouter>,
    );
    expect(screen.getByText('Right first time').nextElementSibling).toHaveTextContent(`${questions.length - 1} of ${questions.length}`);
    expect(screen.getByText('Marked for review').parentElement).toHaveTextContent('1 word');
    expect(screen.getByText('egoist')).toBeInTheDocument();
  });

  it('shows no figures for a part without questions', () => {
    render(
      <MemoryRouter>
        <Checkpoint plan={plan} parts={parts} next={parts[1]} answers={{}} onReadOn={() => {}} onStop={() => {}} />
      </MemoryRouter>,
    );
    expect(screen.queryByText('Right first time')).not.toBeInTheDocument();
  });
});

describe('results', () => {
  it('shows a bar for each of the four skills, from the result', () => {
    completeSession('s01', lessonResult());
    renderAt('/session/1/results');
    const bars = screen.getByText('This session’s skills').parentElement!;
    expect(within(bars).getAllByRole('term').map((t) => t.textContent)).toEqual(['Meaning', 'Practice', 'Recallfocus', 'Challenge']);
    expect(within(bars).getAllByRole('definition').map((d) => d.textContent)).toEqual(['90%', '80%', '20%', '90%']);
  });

  it('numbers the next steps in order, each to an existing screen', () => {
    recordWordResult(['egoist'], false);
    completeSession('s01', lessonResult({ weakWordIds: ['egoist'] }));
    renderAt('/session/1/results');
    const steps = within(screen.getByText('What next').nextElementSibling as HTMLElement).getAllByRole('listitem');
    expect(steps.map((s) => s.textContent!.slice(0, 2))).toEqual(['01', '02', '03', '04']);
    expect(steps.map((s) => within(s).getByRole('link').getAttribute('href'))).toEqual(['/session/2', '/review', '/play', '/map']);
    expect(steps[1]).toHaveTextContent('1 word from this session is marked for review.');
    expect(steps[2]).toHaveTextContent('Quick Play: short rounds from Session 1.');
  });

  it('leaves out Review once the missed words are cleared, and renumbers', () => {
    recordWordResult(['egoist'], false);
    completeSession('s01', lessonResult({ weakWordIds: ['egoist'] }));
    recordWordResult(['egoist'], true, { review: true });
    recordWordResult(['egoist'], true, { review: true });
    renderAt('/session/1/results');
    const steps = within(screen.getByText('What next').nextElementSibling as HTMLElement).getAllByRole('listitem');
    expect(steps.map((s) => within(s).getByRole('link').getAttribute('href'))).toEqual(['/session/2', '/play', '/map']);
    expect(steps.map((s) => s.textContent!.slice(0, 2))).toEqual(['01', '02', '03']);
    expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/');
  });

  // Sessions with no words of their own, from the book's data (the comprehensive tests and Session 37's drills).
  const wordless = content.sessions.filter((s) => s.wordIds.length === 0);
  const whatNext = () => within(screen.getByText('What next').nextElementSibling as HTMLElement).getAllByRole('listitem');

  it('the book has sessions without words of their own', () => {
    expect(wordless.map((s) => s.number)).toEqual([18, 37, 38, 47]);
  });

  it.each(wordless.map((s) => s.number))('Session %i, which has no words, is not sent to see "its words" on the map', (n) => {
    // Every session up to this one finished, as the book requires.
    for (const x of content.sessions.filter((x) => x.number <= n)) completeSession(x.id, lessonResult({ kind: x.kind === 'review' ? 'review' : 'lesson' }));
    renderAt(`/session/${n}/results`);
    expect(screen.queryByText(/this session’s words/)).not.toBeInTheDocument();
    const steps = whatNext();
    const hrefs = steps.map((li) => within(li).getByRole('link').getAttribute('href'));
    expect(hrefs).not.toContain('/map');
    // The other steps are unchanged: read on (unless this is the last session), then Quick Play, numbered in order.
    expect(hrefs).toEqual([...(n < content.totalSessions ? [`/session/${n + 1}`] : []), '/play']);
    expect(steps.map((li) => li.textContent!.slice(0, 2))).toEqual(hrefs.map((_, i) => String(i + 1).padStart(2, '0')));
  });

  it('a session with words still ends on the map step, and it opens the Word Map', async () => {
    completeSession('s01', lessonResult());
    const user = userEvent.setup();
    renderAt('/session/1/results');
    const last = whatNext().at(-1)!;
    expect(last).toHaveTextContent('See this session’s words in their root families.');
    await user.click(within(last).getByRole('link', { name: /Open the Word Map/ }));
    expect(screen.getByRole('heading', { level: 1, name: 'An etymological chart' })).toBeInTheDocument();
  });

  it('a real scored result renders without invented figures', () => {
    const plan = planSession(content.sessionByNumber(1)!, 1);
    completeSession('s01', scoreSession(plan, {}));
    renderAt('/session/1/results');
    expect(screen.getByText('This session’s skills')).toBeInTheDocument();
    expect(screen.queryByText(/NaN|undefined/)).not.toBeInTheDocument();
  });
});

describe('review', () => {
  const missTwice = (id: string) => {
    recordWordResult([id], false);
    recordWordResult([id], false);
  };

  it('groups missed words and says why each is there, from stored counts', () => {
    finish('s01');
    missTwice('egoist');
    recordWordResult(['altruist'], false);
    recordWordResult(['altruist'], true, { review: true });
    renderAt('/review');
    const missed = screen.getByRole('region', { name: 'Missed — marked for review' });
    expect(within(missed).getByText('egoist').parentElement).toHaveTextContent('Session 1 · missed 2 times');
    expect(within(missed).getByText('altruist').parentElement).toHaveTextContent('Session 1 · missed once · one more right answer clears it');
  });

  it('groups top-up words under the skill that needs work, with the session it was weak in', () => {
    completeSession('s01', lessonResult()); // recall 20%
    renderAt('/review');
    expect(screen.queryByRole('region', { name: 'Missed — marked for review' })).not.toBeInTheDocument();
    const group = screen.getByRole('region', { name: 'To strengthen your recall' });
    const items = within(group).getAllByRole('listitem');
    expect(items).toHaveLength(reviewPlan(progressStore.get()).wordIds.length);
    for (const li of items) expect(li).toHaveTextContent('Recall was below 65% in Session 1');
  });

  it('missedReason uses only what is stored', () => {
    const p: Progress = { version: 1, sessions: {}, runs: {}, words: { egoist: { seen: true, correct: 3, wrong: 1, streak: 0, weak: true } } };
    expect(missedReason(p, 'egoist')).toBe('Session 1 · missed once');
  });

  it('practises one skill with the same words, and keeps the scheduling rules', async () => {
    finish('s01');
    missTwice('egoist');
    const user = userEvent.setup();
    renderAt('/review');
    const group = screen.getByRole('group', { name: /practise one skill only/i });
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual(['Meaning', 'Practice', 'Recall']);
    await user.click(within(group).getByRole('button', { name: 'Recall' }));
    expect(screen.getByText(/Practising: Recall/)).toBeInTheDocument();
    // Recall questions are typed: the first asks for the meaning of the word under review.
    expect(screen.getByRole('textbox')).toBeInTheDocument();
  });

  it('reports what a finished review changed, word by word', async () => {
    // No weak skill, so the review holds only the missed word: two questions on egoist.
    completeSession('s01', lessonResult({ recall: tally(9, 10) }));
    recordWordResult(['egoist'], false);
    const user = userEvent.setup();
    renderAt('/review');
    await user.click(within(screen.getByRole('group', { name: /practise one skill only/i })).getByRole('button', { name: 'Meaning' }));
    // Two multiple-choice questions on egoist: answer both right, by finding the correct option.
    for (let i = 0; i < 2; i++) {
      const options = within(screen.getByRole('list', { name: 'Answers' })).getAllByRole('button');
      // Each option reads "<number><label>"; the right one is egoist or its definition.
      const right = options.find((o) => [`egoist`, content.word('egoist').definition].includes(o.textContent!.replace(/^\d/, '')));
      await user.click(right!);
      await user.click(screen.getByRole('button', { name: /next|finish/i }));
    }
    expect(screen.getByText('Cleared (two right in a row): egoist.')).toBeInTheDocument();
    expect(progressStore.get().words.egoist.weak).toBe(false);
  });

  it('reviewOutcome separates cleared, still marked and newly marked words', () => {
    const w = (weak: boolean) => ({ seen: true, correct: 0, wrong: 1, streak: 0, weak });
    const p: Progress = { version: 1, sessions: {}, runs: {}, words: { a: w(false), b: w(true), c: w(true), d: w(false) } };
    expect(reviewOutcome(p, ['a', 'b', 'c', 'd'], ['a', 'b'])).toEqual({ cleared: ['a'], stillMarked: ['b'], newlyMarked: ['c'] });
  });
});

describe('word map', () => {
  // jsdom has no matchMedia; the map asks it whether to scroll a phone's inline entry into view.
  beforeEach(() => {
    window.matchMedia = ((q: string) => ({ matches: q.includes('min-width'), addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  });
  afterEach(() => Reflect.deleteProperty(window, 'matchMedia'));

  it('filters by a reached session only, and shows the others again on "All sessions"', async () => {
    finish('s01', 's02');
    const user = userEvent.setup();
    renderAt('/map');
    const select = screen.getByRole('combobox', { name: 'Show' });
    const options = within(select).getAllByRole('option').map((o) => o.textContent);
    expect(options[0]).toBe('All sessions');
    // Only sessions the learner has reached: never Session 3 or later.
    for (const o of options.slice(1)) expect(Number(o!.match(/Session (\d+)/)![1])).toBeLessThanOrEqual(3);
    expect(options).not.toContainEqual(expect.stringMatching(/Session ([4-9]|\d\d)/));

    await user.selectOptions(select, 's02');
    expect(screen.queryByRole('heading', { name: content.sessionByNumber(1)!.title })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: content.sessionByNumber(2)!.title })).toBeInTheDocument();
    await user.selectOptions(select, 'all');
    expect(screen.getByRole('heading', { name: content.sessionByNumber(1)!.title })).toBeInTheDocument();
  });

  it('switches between chart and list, saying which is on in more than colour', async () => {
    finish('s01', 's02');
    const user = userEvent.setup();
    renderAt('/map');
    const view = screen.getByRole('group', { name: 'View' });
    expect(within(view).getByRole('button', { name: 'Chart' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(within(view).getByRole('button', { name: 'List' }));
    expect(within(view).getByRole('button', { name: 'List' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('figure')).not.toBeInTheDocument(); // the chart's families
    // The list carries the same families and words.
    const ego = screen.getAllByRole('button', { name: /^ego\b/ })[0];
    await user.click(ego);
    expect(ego).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getAllByRole('button', { name: 'egoist' }).length).toBeGreaterThan(0);
  });

  it('a root’s entry names the roots it combines with, only through words and families on the map', async () => {
    finish('s01', 's02', 's03');
    const user = userEvent.setup();
    renderAt('/map');
    await user.click(screen.getAllByRole('button', { name: /^ego/ })[0]);
    const label = screen.getAllByText('Combines with')[0];
    const list = label.nextElementSibling as HTMLElement;
    const named = within(list).getAllByRole('listitem');
    expect(named.length).toBeGreaterThan(0);
    const reached = 4; // Session 4 is current once 1–3 are finished
    for (const li of named) {
      const value = within(li).getByRole('button').textContent!;
      const other = content.roots().find((r) => r.value === value)!;
      // Taught no later than the learner has reached, and shares a word with ego that the learner has met.
      expect(content.session(other.sessionId)!.number).toBeLessThan(reached);
      const sharedText = li.textContent!.split('in ')[1];
      for (const word of sharedText.split(', ')) {
        const w = content.wordsThrough(47).find((x) => x.word === word)!;
        expect(other.wordIds).toContain(w.id);
        expect(content.root('ego').wordIds).toContain(w.id);
      }
    }
  });
});
