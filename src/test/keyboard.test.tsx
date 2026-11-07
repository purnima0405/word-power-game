import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../App';
import { QuestionView, answerKeysLabel, isTypingTarget, yesNoKeys } from '../components/questions';
import { content } from '../content';
import { matchQuestion, meaningQuestion, type Question } from '../engine/questions';
import { createRng } from '../engine/rng';
import { planSession } from '../engine/steps';
import { progressStore } from '../state/progress';
import { DEFAULT_SETTINGS, settingsStore } from '../state/settings';

type YesNo = Extract<Question, { kind: 'yesno' }>;
const yesNo = (labels?: [string, string], answer = true): YesNo => ({
  id: 'yn',
  kind: 'yesno',
  wordIds: ['egoist'],
  prompt: 'Is an egoist interested chiefly in themselves?',
  answer,
  labels,
});
const words = content.sessions[0].wordIds.map((id) => content.word(id));
const choice = () => meaningQuestion(words[0], words, createRng(1));

function renderQuestion(q: Question) {
  const onComplete = vi.fn();
  const onReveal = vi.fn();
  render(<QuestionView question={q} onComplete={onComplete} onReveal={onReveal} />);
  return { onComplete, onReveal };
}
const answered = () => screen.queryByRole('button', { name: /continue/i }) !== null;

beforeEach(() => {
  progressStore.reset();
  settingsStore.reset();
});

describe('which keys a question offers', () => {
  it('gives letters only where the labels make them unambiguous', () => {
    expect(yesNoKeys()).toEqual(['y', 'n']);
    expect(yesNoKeys(['Yes', 'No'])).toEqual(['y', 'n']);
    expect(yesNoKeys(['True', 'False'])).toEqual(['t', 'f']);
    expect(yesNoKeys(['Same', 'Opposite'])).toBeNull();
  });

  it('names the keys each kind of question really has', () => {
    const three: Question = { ...(choice() as Extract<Question, { kind: 'choice' }>) };
    if (three.kind === 'choice') three.options = three.options.slice(0, 3);
    expect(answerKeysLabel(choice())).toBe('1–4');
    expect(answerKeysLabel(three)).toBe('1–3');
    expect(answerKeysLabel(yesNo())).toBe('Y / N');
    expect(answerKeysLabel(yesNo(['True', 'False']))).toBe('T / F');
    expect(answerKeysLabel(yesNo(['Same', 'Opposite']))).toBeNull();
    expect(answerKeysLabel(matchQuestion(words.slice(0, 4), createRng(1), 'm'))).toBeNull();
  });

  it('treats fields and editable text as typing', () => {
    for (const tag of ['input', 'textarea', 'select']) expect(isTypingTarget(document.createElement(tag))).toBe(true);
    const editable = document.createElement('div');
    editable.contentEditable = 'true';
    Object.defineProperty(editable, 'isContentEditable', { value: true }); // jsdom does not compute it
    expect(isTypingTarget(editable)).toBe(true);
    expect(isTypingTarget(document.createElement('button'))).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
  });
});

describe('yes / no shortcuts', () => {
  it.each([
    [undefined, 'y', 'Yes'],
    [undefined, 'N', 'No'],
    [['True', 'False'] as [string, string], 't', 'True'],
    [['True', 'False'] as [string, string], 'f', 'False'],
  ])('labels %j: %s answers %s', async (labels, key, label) => {
    const user = userEvent.setup();
    const { onReveal } = renderQuestion(yesNo(labels));
    await user.keyboard(key);
    expect(answered()).toBe(true);
    expect(onReveal).toHaveBeenCalledTimes(1);
    // The button for the chosen answer is the one now marked, right or wrong.
    expect(screen.getByRole('button', { name: new RegExp(`^${label}`) })).toBeDisabled();
    expect(screen.getByText(/The answer is/)).toBeInTheDocument();
  });

  it('records the answer the key chose', async () => {
    const user = userEvent.setup();
    const { onComplete } = renderQuestion(yesNo(undefined, false));
    await user.keyboard('y'); // wrong: the answer is no
    await user.keyboard('{Enter}');
    expect(onComplete).toHaveBeenCalledWith({ correct: false, missedWordIds: ['egoist'] });
  });

  it('answers once: a second key, or a held key, changes nothing', async () => {
    const user = userEvent.setup();
    const { onReveal, onComplete } = renderQuestion(yesNo());
    await user.keyboard('y');
    await user.keyboard('n');
    fireEvent.keyDown(window, { key: 'n', repeat: true });
    expect(onReveal).toHaveBeenCalledTimes(1);
    await user.keyboard('{Enter}');
    expect(onComplete).toHaveBeenCalledWith({ correct: true, missedWordIds: [] });
  });

  it('ignores a held key that started before the question', () => {
    const { onReveal } = renderQuestion(yesNo());
    fireEvent.keyDown(window, { key: 'y', repeat: true });
    expect(onReveal).not.toHaveBeenCalled();
  });

  it('Same / Opposite has no letter or number keys', async () => {
    const user = userEvent.setup();
    const { onReveal } = renderQuestion(yesNo(['Same', 'Opposite']));
    await user.keyboard('soyn1');
    expect(onReveal).not.toHaveBeenCalled();
    expect(answered()).toBe(false);
  });

  it('ignores number keys, other letters, and keys with a modifier', async () => {
    const user = userEvent.setup();
    const { onReveal } = renderQuestion(yesNo(['True', 'False']));
    await user.keyboard('12yn');
    await user.keyboard('{Control>}t{/Control}{Meta>}f{/Meta}{Alt>}t{/Alt}');
    expect(onReveal).not.toHaveBeenCalled();
  });

  it('ignores keys typed into a field', () => {
    const { onReveal } = renderQuestion(yesNo());
    const field = document.body.appendChild(document.createElement('textarea'));
    fireEvent.keyDown(field, { key: 'y' });
    expect(onReveal).not.toHaveBeenCalled();
    field.remove();
  });

  it('tells assistive technology which key answers', () => {
    renderQuestion(yesNo(['True', 'False']));
    expect(screen.getByRole('button', { name: 'True' })).toHaveAttribute('aria-keyshortcuts', 'T');
    expect(screen.getByRole('button', { name: 'False' })).toHaveAttribute('aria-keyshortcuts', 'F');
  });

  it('offers no shortcut to assistive technology for Same / Opposite', () => {
    renderQuestion(yesNo(['Same', 'Opposite']));
    expect(screen.getByRole('button', { name: 'Same' })).not.toHaveAttribute('aria-keyshortcuts');
  });

  it('still works with keyboard hints hidden', async () => {
    settingsStore.reset({ ...DEFAULT_SETTINGS, keyboardHints: 'hide' });
    const user = userEvent.setup();
    const { onReveal } = renderQuestion(yesNo());
    await user.keyboard('n');
    expect(onReveal).toHaveBeenCalledTimes(1);
  });
});

describe('multiple-choice shortcuts (unchanged)', () => {
  it('number keys answer; letters do nothing', async () => {
    const user = userEvent.setup();
    const { onReveal } = renderQuestion(choice());
    await user.keyboard('yntf');
    expect(onReveal).not.toHaveBeenCalled();
    await user.keyboard('2');
    expect(onReveal).toHaveBeenCalledTimes(1);
    expect(answered()).toBe(true);
  });

  it('a number beyond the options does nothing', async () => {
    const user = userEvent.setup();
    const { onReveal } = renderQuestion(choice());
    await user.keyboard('5');
    expect(onReveal).not.toHaveBeenCalled();
  });

  it('ignores number keys typed into a field', () => {
    const { onReveal } = renderQuestion(choice());
    const field = document.body.appendChild(document.createElement('input'));
    fireEvent.keyDown(field, { key: '1' });
    expect(onReveal).not.toHaveBeenCalled();
    field.remove();
  });

  it('numbers each option for assistive technology', () => {
    renderQuestion(choice());
    const options = within(screen.getByRole('list', { name: 'Answers' })).getAllByRole('button');
    expect(options.map((o) => o.getAttribute('aria-keyshortcuts'))).toEqual(['1', '2', '3', '4']);
  });
});

describe('typed answers', () => {
  it('letters typed into a recall box stay in the box', async () => {
    const user = userEvent.setup();
    const w = content.word('egoist');
    const { onReveal } = renderQuestion({ id: 'tw', kind: 'type-word', wordIds: [w.id], wordId: w.id, clue: w.definition, answers: ['egoist'] });
    await user.keyboard('yntf1');
    expect(screen.getByRole('textbox')).toHaveValue('yntf1');
    expect(onReveal).not.toHaveBeenCalled();
  });
});

describe('the keys hint in the session margin', () => {
  // Session 1's plan for seed 1: step 3 is a 4-option choice, step 34 a Yes/No question from the book.
  const plan = planSession(content.sessionByNumber(1)!, 1);
  const openAt = (stepIndex: number) => {
    progressStore.reset({ version: 1, sessions: {}, words: {}, runs: { s01: { sessionId: 's01', seed: 1, stepIndex, answers: {}, startedAt: '' } } });
    render(
      <MemoryRouter initialEntries={['/session/1']}>
        <AppRoutes />
      </MemoryRouter>,
    );
  };

  it('names Y / N on a yes-or-no question, and Y / N answers it', async () => {
    const i = plan.steps.findIndex((s) => s.type === 'question' && s.question.kind === 'yesno' && !s.question.labels);
    openAt(i);
    expect(await screen.findByText('Y / N answer · ↵ continue · esc leave')).toBeInTheDocument();
    expect(screen.queryByText(/1–4 answer/)).not.toBeInTheDocument();
    await userEvent.setup().keyboard('y');
    expect(screen.getByText(/The answer is/)).toBeInTheDocument();
  });

  it('names the number keys on a multiple-choice question', async () => {
    const i = plan.steps.findIndex((s) => s.type === 'question' && s.question.kind === 'choice');
    const step = plan.steps[i];
    openAt(i);
    const n = step.type === 'question' && step.question.kind === 'choice' ? step.question.options.length : 0;
    expect(await screen.findByText(`1–${n} answer · ↵ continue · esc leave`)).toBeInTheDocument();
  });

  it('is hidden with keyboard hints off, while the keys still answer', async () => {
    settingsStore.reset({ ...DEFAULT_SETTINGS, keyboardHints: 'hide' });
    const i = plan.steps.findIndex((s) => s.type === 'question' && s.question.kind === 'yesno' && !s.question.labels);
    openAt(i);
    await screen.findByText(/Yes or no/i);
    expect(screen.queryByText(/answer · ↵ continue/)).not.toBeInTheDocument();
    await userEvent.setup().keyboard('n');
    expect(screen.getByText(/The answer is/)).toBeInTheDocument();
  });
});

describe('keyboard help', () => {
  it('lists every shortcut on the Settings screen, whatever the hints preference', () => {
    settingsStore.reset({ ...DEFAULT_SETTINGS, keyboardHints: 'hide' });
    render(
      <MemoryRouter initialEntries={['/settings']}>
        <AppRoutes />
      </MemoryRouter>,
    );
    const help = screen.getByRole('region', { name: 'Keyboard shortcuts' });
    for (const keys of ['1 – 4', 'Y / N', 'T / F', 'Enter', 'Esc']) expect(help).toHaveTextContent(keys);
    expect(help).toHaveTextContent(/Same-or-opposite questions have no letter keys/);
  });
});
