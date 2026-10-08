import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../App';
import { progressStore } from '../state/progress';

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  );

beforeEach(() => progressStore.reset());

describe('app', () => {
  it('home points to Session 1 with a single Continue', () => {
    renderAt('/');
    expect(screen.getByText('Session 1')).toBeInTheDocument();
    expect(screen.getByText('0 of 47 sessions')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /continue/i })).toHaveAttribute('href', '/session/1');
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
