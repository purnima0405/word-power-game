import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useNavigate, type NavigateFunction } from 'react-router-dom';
import { AppRoutes } from '../App';
import { content } from '../content';
import { partsOf } from '../engine/parts';
import { planSession } from '../engine/steps';
import { progressStore, type Progress } from '../state/progress';

// Session 2's plan for seed 1 ends on a multiple-choice question: '1' answers it, Enter finishes.
const SEED = 1;
const lastStep = planSession(content.sessionByNumber(2)!, SEED).steps.length - 1;
const s01Done = { completed: true, bestMastery: 90, completedAt: '2026-10-01T00:00:00.000Z', plays: 1 };

let navigate: NavigateFunction;
function GrabNavigate() {
  navigate = useNavigate();
  return null;
}
const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <GrabNavigate />
      <AppRoutes />
    </MemoryRouter>,
  );

/** Session 2 under way and one answer from the end. */
function atLastStep(): Progress {
  return {
    version: 1,
    sessions: { s01: s01Done },
    words: {},
    runs: { s02: { sessionId: 's02', seed: SEED, stepIndex: lastStep, answers: {}, startedAt: '2026-10-02T00:00:00.000Z' } },
  };
}

async function finishSession2() {
  const user = userEvent.setup();
  await screen.findByText(/^\s*Session 2 of 47/);
  await user.keyboard('1');
  await user.keyboard('{Enter}');
  await screen.findByRole('heading', { name: 'Finis.' });
}

beforeEach(() => progressStore.reset());

describe('finishing a session', () => {
  it('records the result and leaves no run behind', async () => {
    progressStore.reset(atLastStep());
    renderAt('/session/2');
    await finishSession2();

    const p = progressStore.get();
    expect(p.runs).toEqual({});
    expect(p.sessions.s02).toMatchObject({ completed: true, plays: 1 });
    expect(p.sessions.s02.lastResult).toBeDefined();
    expect(p.sessions.s01).toEqual(s01Done);
  });

  it('keeps the finished result while the results page is open', async () => {
    progressStore.reset(atLastStep());
    renderAt('/session/2');
    await finishSession2();
    const result = progressStore.get().sessions.s02.lastResult;

    // Let any pending effects and transitions settle; nothing may start a run or touch the result.
    await act(async () => {});
    expect(progressStore.get().runs.s02).toBeUndefined();
    expect(progressStore.get().sessions.s02.lastResult).toBe(result);
  });

  it('replaying a finished session starts a fresh run, in the same app', async () => {
    progressStore.reset(atLastStep());
    renderAt('/session/2');
    await finishSession2();
    const result = progressStore.get().sessions.s02.lastResult;

    await act(async () => navigate('/session/2'));
    await screen.findByRole('button', { name: /start session/i });
    const run = progressStore.get().runs.s02;
    expect(run).toMatchObject({ sessionId: 's02', stepIndex: 0, answers: {} });
    // The earlier result stays until the replay itself is finished.
    expect(progressStore.get().sessions.s02).toMatchObject({ completed: true, plays: 1, lastResult: result });
  });

  it('replaying a finished session from a fresh load starts a run', async () => {
    progressStore.reset({ ...atLastStep(), runs: {}, sessions: { s01: s01Done, s02: { ...s01Done } } });
    renderAt('/session/2');
    await screen.findByRole('button', { name: /start session/i });
    expect(progressStore.get().runs.s02).toMatchObject({ sessionId: 's02', stepIndex: 0 });
  });

  it('entering a session for the first time starts a run', async () => {
    renderAt('/session/1');
    await screen.findByRole('button', { name: /start session/i });
    expect(progressStore.get().runs.s01).toMatchObject({ sessionId: 's01', stepIndex: 0 });
  });

  it('reopening a session under way resumes its run unchanged', async () => {
    const before = atLastStep();
    progressStore.reset(before);
    renderAt('/session/2');
    await screen.findByText(/^\s*Session 2 of 47/);
    expect(progressStore.get().runs.s02).toEqual(before.runs.s02);
  });
});

describe('finishing a part', () => {
  it('shows the checkpoint and adds the part to the history', async () => {
    const plan = planSession(content.sessionByNumber(2)!, SEED);
    const parts = partsOf(plan);
    // A part (not the last) that ends on a multiple-choice question, answered with '1' then Enter.
    const part = parts.slice(0, -1).find((p) => {
      const s = plan.steps[p.end - 1];
      return s.type === 'question' && s.question.kind === 'choice';
    })!;
    progressStore.reset({
      ...atLastStep(),
      runs: { s02: { sessionId: 's02', seed: SEED, stepIndex: part.end - 1, answers: {}, startedAt: '2026-10-02T00:00:00.000Z' } },
    });
    renderAt('/session/2');
    const user = userEvent.setup();
    await screen.findByText(/^\s*Session 2 of 47/);
    await user.keyboard('1');
    await user.keyboard('{Enter}');

    expect(await screen.findByRole('heading', { name: /a good place to\s*set the book down/i })).toBeInTheDocument();
    const p = progressStore.get();
    expect(p.runs.s02.stepIndex).toBe(part.end);
    expect(p.history).toEqual([
      expect.objectContaining({ kind: 'part', title: `Session 2 · Part ${part.number} of ${parts.length} finished`, detail: expect.stringContaining('of 1 right first time') }),
    ]);
  });
});
