import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../App';
import { Drill, type DrillScore } from '../components/Drill';
import { content } from '../content';
import { lastDays, localDay } from '../engine/calendar';
import { meaningQuestion } from '../engine/questions';
import { createRng } from '../engine/rng';
import type { SessionResult } from '../engine/scoring';
import { ProgressScreen } from '../screens/Progress';
import { IDLE_AFTER_MS, creditedMs, useActiveTime } from '../state/activeTime';
import {
  ACTIVE_DAYS_KEPT,
  HISTORY_LIMIT,
  STORAGE_KEY,
  addActiveTime,
  completeSession,
  progressStore,
  recordActivity,
  recordBest,
} from '../state/progress';
import { settingsStore } from '../state/settings';
import { WELCOME_KEY } from '../state/welcome';

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  );
const result = { mastery: 72 } as SessionResult;

beforeEach(() => {
  progressStore.reset();
  settingsStore.reset();
});
afterEach(() => vi.useRealTimers());

describe('saved progress: the newer optional fields', () => {
  it('progress saved before they existed loads unchanged, and they are added only when used', async () => {
    const old = { version: 1, sessions: {}, words: { egoist: { seen: true, correct: 1, wrong: 0, streak: 1, weak: false } }, runs: {} };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(old));
    vi.resetModules();
    const fresh = await import('../state/progress');
    expect(fresh.progressStore.get()).toEqual(old);
    fresh.recordBest('duel', 4);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual({ ...old, bests: { duel: 4 } });
  });

  it('a damaged optional field is dropped, keeping the progress around it', async () => {
    const saved = { version: 1, sessions: { s01: { completed: true, bestMastery: 80, plays: 1 } }, words: {}, runs: {}, history: 'oops', activeSeconds: [3], bests: null };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    vi.resetModules();
    const fresh = await import('../state/progress');
    const p = fresh.progressStore.get();
    expect(p.sessions.s01.completed).toBe(true);
    expect(p.history).toBeUndefined();
    expect(p.activeSeconds).toBeUndefined();
  });

  it('history keeps the latest HISTORY_LIMIT entries', () => {
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) recordActivity({ kind: 'review', title: `Review ${i}`, detail: '' });
    const history = progressStore.get().history!;
    expect(history).toHaveLength(HISTORY_LIMIT);
    expect(history[0].title).toBe('Review 5');
    expect(history.at(-1)!.title).toBe(`Review ${HISTORY_LIMIT + 4}`);
  });

  it('completing a session adds it to the history with its score and level', () => {
    completeSession('s01', result, new Date(2026, 10, 7, 9));
    expect(progressStore.get().history).toEqual([
      { at: new Date(2026, 10, 7, 9).toISOString(), kind: 'session', title: 'Session 1 completed', detail: 'Personality Types · 72% · Learning' },
    ]);
  });

  it('active time is credited to the local day, keeping the last ACTIVE_DAYS_KEPT days', () => {
    const start = new Date(2026, 0, 1, 23, 59);
    addActiveTime(30, start);
    addActiveTime(45, start);
    addActiveTime(10, new Date(2026, 0, 2, 0, 1));
    expect(progressStore.get().activeSeconds).toEqual({ '2026-01-01': 75, '2026-01-02': 10 });
    for (let d = 0; d < ACTIVE_DAYS_KEPT + 3; d++) addActiveTime(60, new Date(2026, 1, 1 + d));
    const days = Object.keys(progressStore.get().activeSeconds!);
    expect(days).toHaveLength(ACTIVE_DAYS_KEPT);
    expect(days).not.toContain('2026-01-01');
  });

  it('a Quick Play best only ever goes up', () => {
    expect(recordBest('rush', 5)).toBe(true);
    expect(recordBest('rush', 3)).toBe(false);
    expect(recordBest('rush', 5)).toBe(false);
    expect(recordBest('rush', 7)).toBe(true);
    expect(progressStore.get().bests).toEqual({ rush: 7 });
  });
});

describe('active time', () => {
  it('credits the gap between interactions, but not a gap long enough to be time away', () => {
    expect(creditedMs(null, 1000)).toBe(0);
    expect(creditedMs(0, 30_000)).toBe(30_000);
    expect(creditedMs(0, IDLE_AFTER_MS)).toBe(IDLE_AFTER_MS);
    expect(creditedMs(0, IDLE_AFTER_MS + 1)).toBe(0);
  });

  function Tracked({ paused = false }: { paused?: boolean }) {
    useActiveTime(paused);
    return null;
  }
  const today = () => progressStore.get().activeSeconds?.[localDay(new Date())] ?? 0;
  const click = () => window.dispatchEvent(new Event('pointerdown'));

  it('counts active stretches, skips idle ones, and saves what is left on leaving', () => {
    vi.useFakeTimers({ now: new Date(2026, 10, 7, 10) });
    const view = render(<Tracked />);
    vi.advanceTimersByTime(20_000);
    click(); // 20 s since opening
    vi.advanceTimersByTime(IDLE_AFTER_MS + 60_000);
    click(); // away too long: nothing
    vi.advanceTimersByTime(5_000);
    view.unmount(); // 5 s, saved on leaving
    expect(today()).toBe(25);
  });

  it('counts nothing while paused, and resumes from the moment of resuming', () => {
    vi.useFakeTimers({ now: new Date(2026, 10, 7, 10) });
    const view = render(<Tracked />);
    vi.advanceTimersByTime(10_000);
    view.rerender(<Tracked paused />); // 10 s credited
    click();
    vi.advanceTimersByTime(30_000);
    click(); // paused: neither click counts
    view.rerender(<Tracked />);
    vi.advanceTimersByTime(4_000);
    click(); // 4 s
    view.unmount();
    expect(today()).toBe(14);
  });

  it('stops while the page is hidden', () => {
    vi.useFakeTimers({ now: new Date(2026, 10, 7, 10) });
    const visibility = vi.spyOn(document, 'visibilityState', 'get');
    const view = render(<Tracked />);
    vi.advanceTimersByTime(8_000);
    visibility.mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange')); // 8 s credited
    vi.advanceTimersByTime(60_000);
    visibility.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(2_000);
    click(); // 2 s
    view.unmount();
    visibility.mockRestore();
    expect(today()).toBe(10);
  });
});

describe('a timed drill', () => {
  const words = content.wordsOf(content.sessionByNumber(1)!);
  const questions = words.slice(0, 3).map((w) => meaningQuestion(w, words, createRng(1)));

  function renderDrill(onFinish: (s: DrillScore) => void) {
    return render(
      <MemoryRouter>
        <Drill title="Root Rush" context="test" questions={questions} timeLimit={5} onFinish={onFinish} onRestart={() => {}} />
      </MemoryRouter>,
    );
  }

  it('ends when the clock runs out, reporting the score once', () => {
    vi.useFakeTimers();
    const onFinish = vi.fn();
    renderDrill(onFinish);
    expect(screen.getByText('0:05')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(5_000));
    expect(screen.getByText('Time ran out after 0 of 3.')).toBeInTheDocument();
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith({ correct: 0, total: 3, timedOut: true });
  });

  it('can be paused, which stops the clock and hides the question', () => {
    vi.useFakeTimers();
    renderDrill(vi.fn());
    act(() => vi.advanceTimersByTime(2_000));
    act(() => screen.getByRole('button', { name: 'Pause' }).click());
    expect(screen.queryByText('What does this word mean?')).not.toBeInTheDocument();
    act(() => vi.advanceTimersByTime(30_000));
    expect(screen.getByText('0:03')).toBeInTheDocument();
    act(() => screen.getByRole('button', { name: 'Resume' }).click());
    expect(screen.getByText('What does this word mean?')).toBeInTheDocument();
  });
});

describe('My Progress', () => {
  const now = new Date(2026, 10, 7, 18);
  const renderProgress = () =>
    render(
      <MemoryRouter>
        <ProgressScreen now={now} />
      </MemoryRouter>,
    );

  it('a new learner sees zeros and empty states, never sample figures', () => {
    renderProgress();
    expect(screen.getByText(/0 of 47 sessions finished · 0 words met · 0 minutes this week/)).toBeInTheDocument();
    expect(screen.getByText(/will be listed here/)).toBeInTheDocument();
    expect(screen.getByText(/appears after your first session/)).toBeInTheDocument();
  });

  it('shows today against the daily goal and the week’s minutes, read from saved time', () => {
    settingsStore.reset({ ...settingsStore.get(), dailyGoal: 20 });
    const [, , , , , yesterday, today] = lastDays(now, 7);
    progressStore.reset({ version: 1, sessions: {}, words: {}, runs: {}, activeSeconds: { [today]: 12 * 60 + 20, [yesterday]: 30 * 60, '2026-10-01': 600 } });
    renderProgress();
    expect(screen.getByText(/42 minutes this week/)).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: '12 of 20 minutes today' })).toBeInTheDocument();
    const week = within(screen.getByRole('heading', { name: /this week/i }).parentElement!);
    expect(week.getByText('Today: 12 minutes')).toBeInTheDocument();
    expect(week.getByText('Yesterday: 30 minutes')).toBeInTheDocument();
  });

  it('lists the history newest first', () => {
    recordActivity({ kind: 'part', title: 'Session 1 · Part 1 of 3 finished', detail: 'The ideas' }, new Date(2026, 10, 7, 9));
    recordActivity({ kind: 'play', title: 'Quick Play · Root Rush', detail: '6 of 8' }, new Date(2026, 10, 7, 10));
    renderProgress();
    const rows = within(screen.getByRole('heading', { name: 'Learning history' }).parentElement!).getAllByRole('listitem');
    expect(rows.map((r) => r.textContent)).toEqual([expect.stringContaining('Root Rush'), expect.stringContaining('Part 1 of 3')]);
  });

  it('is in the main navigation', () => {
    localStorage.setItem(WELCOME_KEY, '1');
    renderAt('/');
    for (const nav of screen.getAllByRole('navigation', { name: 'Main' })) {
      expect(within(nav).getByRole('link', { name: /progress/i })).toHaveAttribute('href', '/progress');
    }
  });
});

describe('Welcome', () => {
  it('greets a brand-new learner once, instead of Home', () => {
    const first = renderAt('/');
    expect(screen.getByRole('heading', { level: 1, name: 'Word Power Made Easy' })).toBeInTheDocument();
    expect(screen.getByText(/47 sessions · .* words · 3 comprehensive tests/)).toBeInTheDocument();
    first.unmount();
    renderAt('/');
    expect(screen.getByRole('heading', { name: 'Session 1' })).toBeInTheDocument();
  });

  it('never stands between a learner with progress and the book', () => {
    completeSession('s01', result);
    renderAt('/');
    expect(screen.getByRole('heading', { name: 'Session 2' })).toBeInTheDocument();
  });

  it('stays available from About in Settings', async () => {
    localStorage.setItem(WELCOME_KEY, '1');
    const user = userEvent.setup();
    renderAt('/settings');
    await user.click(screen.getByRole('link', { name: /about word power/i }));
    expect(screen.getByRole('heading', { level: 1, name: 'Word Power Made Easy' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /open the book/i })).toHaveAttribute('href', '/');
  });
});
