import { useState } from 'react';
import { Eyebrow, cx, speechSupported } from '../components/ui';
import { updateSettings, useSettings, type Settings } from '../state/settings';

type Option<V extends string> = { value: V; label: string };

/** Display preferences for this device. Each change applies at once and is saved if it can be. */
export function SettingsScreen() {
  const settings = useSettings();
  // Which preference last changed, and whether it was saved: reported beside that preference.
  const [last, setLast] = useState<{ key: keyof Settings; saved: boolean } | null>(null);

  function change<K extends keyof Settings>(key: K, value: Settings[K]) {
    setLast({ key, saved: updateSettings({ [key]: value }) });
  }
  const statusFor = (key: keyof Settings) => (last?.key === key ? last.saved : null);

  return (
    <div>
      <Eyebrow>Preferences</Eyebrow>
      <h1 className="mt-3 font-display text-[52px] leading-[0.95] sm:text-[72px]">Settings</h1>
      <p className="mt-3 font-serif text-[19px] italic text-ink-soft">How the book looks and behaves on this device.</p>

      <div className="mt-9 border-t border-ink">
        <Choice
          name="theme"
          legend="Theme"
          description="Match device follows your system’s light or dark setting, and changes when it does."
          value={settings.theme}
          options={[
            { value: 'system', label: 'Match device' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
          onChange={(v) => change('theme', v)}
          saved={statusFor('theme')}
        />
        <Choice
          name="motion"
          legend="Motion"
          description="Reduce motion turns off decorative animation. Follow device uses your system’s setting."
          value={settings.motion}
          options={[
            { value: 'system', label: 'Follow device' },
            { value: 'reduce', label: 'Reduce motion' },
            { value: 'allow', label: 'Allow motion' },
          ]}
          onChange={(v) => change('motion', v)}
          saved={statusFor('motion')}
        />
        <Choice
          name="keyboardHints"
          legend="Keyboard hints"
          description="Show or hide keyboard hints on larger screens. This does not affect keyboard shortcuts."
          value={settings.keyboardHints}
          options={[
            { value: 'show', label: 'Show' },
            { value: 'hide', label: 'Hide' },
          ]}
          onChange={(v) => change('keyboardHints', v)}
          saved={statusFor('keyboardHints')}
        />
        <Choice
          name="pronunciation"
          legend="Pronunciation button"
          description={
            speechSupported()
              ? 'The button beside each word that says it aloud. The written pronunciation is always shown.'
              : 'The button beside each word that says it aloud. This browser can’t speak words aloud, so the button doesn’t appear either way.'
          }
          value={settings.pronunciation}
          options={[
            { value: 'show', label: 'Show' },
            { value: 'hide', label: 'Hide' },
          ]}
          onChange={(v) => change('pronunciation', v)}
          saved={statusFor('pronunciation')}
        />
      </div>

      {/* Help, not a hint: always here, whatever the keyboard-hints preference. */}
      <section aria-labelledby="shortcuts-heading" className="mt-12">
        <h2 id="shortcuts-heading" className="font-serif text-[20px] leading-snug">
          Keyboard shortcuts
        </h2>
        <dl className="mt-4 border-t border-ink">
          {SHORTCUTS.map(([keys, does]) => (
            <div key={keys} className="flex items-baseline gap-5 border-b border-line py-3">
              <dt className="w-20 shrink-0 font-mono text-[13px] text-ink">{keys}</dt>
              <dd className="text-[14px] leading-relaxed text-ink-soft">{does}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-[13px] leading-relaxed text-muted">
          Same-or-opposite questions have no letter keys; use Tab to reach an answer, then Enter. Shortcuts never act while you are typing in a box.
        </p>
      </section>
    </div>
  );
}

const SHORTCUTS: [string, string][] = [
  ['1 – 4', 'Choose a multiple-choice answer by its number'],
  ['Y / N', 'Answer a yes-or-no question'],
  ['T / F', 'Answer a true-or-false question'],
  ['Enter', 'Check a typed answer, or continue once you’ve answered'],
  ['Esc', 'Leave a session — your place is kept'],
];

function Choice<V extends string>({
  name,
  legend,
  description,
  value,
  options,
  onChange,
  saved,
}: {
  name: string;
  legend: string;
  description: string;
  value: V;
  options: Option<V>[];
  onChange: (value: V) => void;
  /** Whether the latest change here was saved; null when nothing has changed here. */
  saved: boolean | null;
}) {
  return (
    <fieldset className="border-b border-line py-6" aria-describedby={`${name}-description`}>
      <legend className="float-left w-full font-serif text-[20px] leading-snug">{legend}</legend>
      <p id={`${name}-description`} className="clear-left pt-1 text-[14px] leading-relaxed text-ink-soft">
        {description}
      </p>
      <div className={cx('mt-4 grid border border-ink sm:inline-grid', options.length === 3 ? 'grid-cols-3' : 'grid-cols-2')}>
        {options.map((o) => (
          <label
            key={o.value}
            className={cx(
              'relative flex min-h-11 cursor-pointer items-center justify-center border-ink px-3 py-2 text-center font-sans text-[14px] font-medium leading-tight transition-colors sm:px-5',
              'not-last:border-r has-[:checked]:bg-ink has-[:checked]:text-paper [&:not(:has(:checked))]:hover:bg-ink/5',
              'has-[:focus-visible]:z-10 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent',
            )}
          >
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="sr-only" />
            {o.label}
          </label>
        ))}
      </div>
      <p role="status" className="mt-2 min-h-5 font-mono text-[11px] uppercase tracking-[0.08em]">
        {saved === true && <span className="text-muted">Saved on this device</span>}
        {saved === false && <span className="normal-case tracking-normal text-accent">Applied for now, but it couldn’t be saved on this device.</span>}
      </p>
    </fieldset>
  );
}
