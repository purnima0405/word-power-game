import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../App';
import { QuestionView } from '../components/questions';
import { SpeakButton } from '../components/ui';
import { content } from '../content';
import { meaningQuestion } from '../engine/questions';
import { createRng } from '../engine/rng';
import { progressStore } from '../state/progress';
import { DEFAULT_SETTINGS, SETTINGS_KEY, settingsStore, type Settings } from '../state/settings';

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  );
const prefer = (patch: Partial<Settings>) => settingsStore.reset({ ...DEFAULT_SETTINGS, ...patch });

beforeEach(() => {
  progressStore.reset();
  settingsStore.reset();
  localStorage.clear(); // the resets above save; each test starts with nothing stored
});
afterEach(() => vi.restoreAllMocks());

describe('settings screen', () => {
  it('is reachable from the running head', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await user.click(screen.getByRole('link', { name: 'Settings' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument();
  });

  it('labels each preference as a group of choices showing the current value', () => {
    prefer({ theme: 'dark', keyboardHints: 'hide' });
    renderAt('/settings');
    const group = (name: string) => screen.getByRole('group', { name });
    expect(within(group('Theme')).getByRole('radio', { name: 'Dark' })).toBeChecked();
    expect(within(group('Motion')).getByRole('radio', { name: 'Follow device' })).toBeChecked();
    expect(within(group('Keyboard hints')).getByRole('radio', { name: 'Hide' })).toBeChecked();
    expect(within(group('Pronunciation button')).getByRole('radio', { name: 'Show' })).toBeChecked();
    expect(group('Theme')).toHaveAccessibleDescription(/Match device follows your system/);
  });

  it('applies and saves a change, and says so', async () => {
    const user = userEvent.setup();
    renderAt('/settings');
    const theme = screen.getByRole('group', { name: 'Theme' });
    await user.click(within(theme).getByRole('radio', { name: 'Light' }));

    expect(within(theme).getByRole('radio', { name: 'Light' })).toBeChecked();
    expect(settingsStore.get().theme).toBe('light');
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY)!).theme).toBe('light');
    expect(within(theme).getByRole('status')).toHaveTextContent('Saved on this device');
  });

  it('can be changed from the keyboard alone', async () => {
    const user = userEvent.setup();
    renderAt('/settings');
    const motion = screen.getByRole('group', { name: 'Motion' });
    within(motion).getByRole('radio', { name: 'Follow device' }).focus();
    await user.keyboard('{ArrowRight}');
    expect(within(motion).getByRole('radio', { name: 'Reduce motion' })).toBeChecked();
    expect(settingsStore.get().motion).toBe('reduce');
  });

  it('does not claim a change was saved when it could not be', async () => {
    const user = userEvent.setup();
    renderAt('/settings');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });
    const hints = screen.getByRole('group', { name: 'Keyboard hints' });
    await user.click(within(hints).getByRole('radio', { name: 'Hide' }));

    expect(within(hints).getByRole('radio', { name: 'Hide' })).toBeChecked();
    expect(within(hints).getByRole('status')).toHaveTextContent('Applied for now, but it couldn’t be saved on this device.');
    expect(screen.queryByText('Saved on this device')).not.toBeInTheDocument();
  });
});

describe('keyboard hints', () => {
  const choice = () => {
    const words = content.sessions[0].wordIds.map((id) => content.word(id));
    return meaningQuestion(words[0], words, createRng(1));
  };

  it('are shown in the session margin by default', async () => {
    const user = userEvent.setup();
    renderAt('/session/1');
    await user.click(await screen.findByRole('button', { name: /start session/i }));
    expect(screen.getByText('↵ continue · esc leave')).toBeInTheDocument();
  });

  it('can be hidden, and Esc still leaves the session', async () => {
    prefer({ keyboardHints: 'hide' });
    const user = userEvent.setup();
    renderAt('/session/1');
    await user.click(await screen.findByRole('button', { name: /start session/i }));
    expect(screen.queryByText(/esc leave/)).not.toBeInTheDocument();
    expect(screen.queryByText('Keys')).not.toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.getByRole('heading', { name: 'Session 1' })).toBeInTheDocument();
  });

  it.each(['show', 'hide'] as const)('when set to %s, number keys still answer and only the Enter reminder changes', async (keyboardHints) => {
    prefer({ keyboardHints });
    const user = userEvent.setup();
    const onComplete = vi.fn();
    const q = choice();
    render(<QuestionView question={q} onComplete={onComplete} />);

    await user.keyboard('1');
    expect(screen.getByRole('button', { name: /continue/i })).toBeInTheDocument();
    expect(screen.queryByText('↵ Enter') !== null).toBe(keyboardHints === 'show');

    await user.keyboard('{Enter}');
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});

describe('pronunciation button', () => {
  const withSpeech = () => Object.defineProperty(window, 'speechSynthesis', { value: { speak: vi.fn(), cancel: vi.fn() }, configurable: true });
  afterEach(() => Reflect.deleteProperty(window, 'speechSynthesis'));

  it('is shown where the browser can speak', () => {
    withSpeech();
    render(<SpeakButton text="egoist" />);
    expect(screen.getByRole('button', { name: 'Hear "egoist"' })).toBeInTheDocument();
  });

  it('can be hidden', () => {
    withSpeech();
    prefer({ pronunciation: 'hide' });
    render(<SpeakButton text="egoist" />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('never appears where the browser cannot speak, whatever the preference', () => {
    prefer({ pronunciation: 'show' });
    render(<SpeakButton text="egoist" />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('when hidden, leaves the word and its written pronunciation in place', async () => {
    withSpeech();
    prefer({ pronunciation: 'hide' });
    const user = userEvent.setup();
    renderAt('/session/1');
    await user.click(await screen.findByRole('button', { name: /start session/i }));
    await user.click(screen.getByRole('button', { name: /reveal the word/i }));
    expect(screen.getByRole('heading', { name: 'egoist' })).toBeInTheDocument();
    expect(screen.getByText(content.word('egoist').pronunciation!)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /hear/i })).not.toBeInTheDocument();
  });
});
