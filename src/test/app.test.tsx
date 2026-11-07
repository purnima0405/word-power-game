import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../App';
import { progressStore } from '../state/progress';
import { markWelcomeSeen } from '../state/welcome';

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  );

beforeEach(() => progressStore.reset());

describe('app', () => {
  it('home points to Session 1 with a single primary action', () => {
    markWelcomeSeen();
    renderAt('/');
    expect(screen.getByRole('heading', { name: 'Session 1' })).toBeInTheDocument();
    expect(screen.getByText(/of 47 sessions/)).toBeInTheDocument();
    const primary = screen.getAllByRole('link', { name: /(begin|continue) session/i });
    expect(primary).toHaveLength(1);
    expect(primary[0]).toHaveAttribute('href', '/session/1');
  });

  it('home says Continue once a session is under way', async () => {
    progressStore.reset({ version: 1, sessions: {}, words: {}, runs: { s01: { sessionId: 's01', seed: 1, stepIndex: 5, answers: {}, startedAt: '' } } });
    renderAt('/');
    expect(screen.getByRole('link', { name: /continue session 1/i })).toHaveAttribute('href', '/session/1');
    expect(screen.getByText(/you stopped at/i)).toBeInTheDocument();
  });

  it('the session close button leaves to Home (progress kept)', async () => {
    renderAt('/session/1');
    const close = await screen.findByRole('link', { name: /leave session/i });
    expect(close).toHaveAttribute('href', '/');
    expect(progressStore.get().runs.s01).toBeDefined();
  });

  it('contents show each session’s subtitle beneath its title', () => {
    renderAt('/learn');
    const s2 = screen.getByText('ego, I · alter, other');
    expect(s2.previousElementSibling).toHaveTextContent('Origins and Related Words');
    const s18 = screen.getByText('Sessions 1–17');
    expect(s18.previousElementSibling).toHaveTextContent('Comprehensive Test I');
  });

  it('contents link only the current session; locked sessions are not links', () => {
    renderAt('/learn');
    const current = screen.getByRole('link', { name: /Personality Types/ });
    expect(current).toHaveAttribute('href', '/session/1');
    expect(screen.getAllByRole('link', { name: /^\d\d/ })).toEqual([current]);
    const locked = screen.getByText('ego, I · alter, other').closest('[aria-disabled]');
    expect(locked).not.toBeNull();
    expect(locked!.closest('a')).toBeNull();
  });

  it('Session 2 is locked until Session 1 is complete', () => {
    renderAt('/session/2');
    expect(screen.getByText('Session 2 is locked')).toBeInTheDocument();
  });

  it('Session 1 starts with the intro, then the first idea, then the word', async () => {
    const user = userEvent.setup();
    renderAt('/session/1');
    expect(await screen.findByText('Session 1 of 47')).toBeInTheDocument();
    expect(screen.getByText('Teaser preview')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /start session/i }));
    expect(screen.getByText('me first')).toBeInTheDocument();
    expect(screen.getByText('Word 1 of 10')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /reveal the word/i }));
    expect(screen.getByRole('heading', { name: 'egoist' })).toBeInTheDocument();
    // Progress is saved mid-session.
    expect(progressStore.get().runs.s01.stepIndex).toBe(2);
  });
});
