import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useSettings } from '../state/settings';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

/** The colour of a mastery level's label (see MASTERY_LEVELS): never the only signal, always beside the label. */
export const levelColor = (id: string) => (id === 'mastered' ? 'text-good' : id === 'learning' ? 'text-ink-soft' : 'text-bad');

/**
 * primary — the one rubric-red action on a screen
 * ink     — in-session Next / Continue
 * secondary — outlined (Stop, Review)
 * ghost   — quiet text button
 */
type Variant = 'primary' | 'ink' | 'secondary' | 'ghost';

const variants: Record<Variant, string> = {
  primary: 'bg-accent text-paper hover:bg-accent-strong active:translate-y-px disabled:bg-line-strong disabled:text-muted',
  ink: 'bg-ink text-paper hover:bg-ink-soft active:translate-y-px disabled:bg-line-strong disabled:text-muted',
  secondary: 'bg-transparent text-ink border border-ink hover:bg-ink/5 active:translate-y-px disabled:opacity-50',
  ghost: 'text-ink-soft hover:text-ink hover:bg-ink/5 disabled:opacity-50',
};

const buttonBase =
  'inline-flex items-center justify-center gap-2.5 rounded-[2px] px-6 h-[52px] font-sans text-[0.9375rem] font-semibold tracking-[0.01em] transition-colors duration-150 disabled:cursor-not-allowed select-none'

export function Button({
  variant = 'primary',
  block,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; block?: boolean }) {
  return <button {...props} className={cx(buttonBase, variants[variant], block && 'w-full', className)} />;
}

export function ButtonLink({
  to,
  variant = 'primary',
  block,
  children,
  className,
}: {
  to: string;
  variant?: Variant;
  block?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Link to={to} className={cx(buttonBase, variants[variant], block && 'w-full', className)}>
      {children}
    </Link>
  );
}

/** The small mono label above a title. `as` makes it a heading where it is the only title a page has. */
export function Eyebrow({
  children,
  className,
  as: Tag = 'p',
  id,
}: {
  children: ReactNode;
  className?: string;
  as?: 'p' | 'h1' | 'h2';
  id?: string;
}) {
  return (
    <Tag id={id} className={cx('font-mono text-[0.6875rem] font-medium uppercase tracking-[0.08em] text-muted', className)}>
      {children}
    </Tag>
  );
}

export function ProgressBar({
  value,
  className,
  label,
  size = 'md',
}: {
  value: number;
  className?: string;
  label?: string;
  size?: 'sm' | 'md';
}) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      className={cx('w-full overflow-hidden bg-line/70', size === 'sm' ? 'h-[3px]' : 'h-1', className)}
    >
      <div className="h-full bg-ink transition-[width] duration-500 ease-out" style={{ width: `${pct}%` }} />
    </div>
  );
}

export const speechSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

/** Hidden when the learner turns pronunciation off, and where the browser can't speak. */
export function SpeakButton({ text, className }: { text: string; className?: string }) {
  const { pronunciation } = useSettings();
  if (!speechSupported() || pronunciation === 'hide') return null;
  return (
    <button
      type="button"
      aria-label={`Hear "${text}"`}
      onClick={() => {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text.replace(/^to\s+/i, ''));
        u.rate = 0.85;
        window.speechSynthesis.speak(u);
      }}
      className={cx(
        'inline-flex h-9 w-9 items-center justify-center rounded-full text-muted transition hover:bg-accent-soft hover:text-accent',
        className,
      )}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M11 5 6 9H3v6h3l5 4V5Z" />
        <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
      </svg>
    </button>
  );
}

export function Check({ className }: { className?: string }) {
  return (
    <svg className={className} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M5 12.5 10 17 19 7.5" />
    </svg>
  );
}

export function Lock({ className }: { className?: string }) {
  return (
    <svg className={className} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

export function Arrow({ className }: { className?: string }) {
  return (
    <svg className={className} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

/** Correct / incorrect feedback, set as a margin note in the red (or green) pen. */
export function Feedback({
  correct,
  title,
  children,
  label,
}: {
  correct: boolean;
  title?: string;
  children?: ReactNode;
  label?: string;
}) {
  return (
    <div
      role="status"
      className={cx('animate-rise border-l-2 py-1 pl-4 sm:pl-5', correct ? 'border-good' : 'border-bad')}
    >
      <p className={cx('flex items-center gap-2 font-serif text-[1.0625rem] italic', correct ? 'text-good' : 'text-bad')}>
        {correct ? <Check className="h-4 w-4 shrink-0" /> : <span aria-hidden className="not-italic">✕</span>}
        {label ?? (correct ? 'Right.' : 'Not quite.')}
      </p>
      {title && <p className="mt-2 font-display text-[1.625rem] leading-tight text-ink">{title}</p>}
      {children && <div className="mt-1 font-serif text-[1.0625rem] leading-relaxed text-ink-soft">{children}</div>}
    </div>
  );
}
