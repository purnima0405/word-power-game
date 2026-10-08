import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router-dom';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

type Variant = 'primary' | 'secondary' | 'ghost';

const variants: Record<Variant, string> = {
  primary:
    'bg-accent text-white shadow-sm shadow-accent/20 hover:bg-accent-strong active:translate-y-px disabled:bg-line-strong disabled:shadow-none',
  secondary: 'bg-card text-ink border border-line-strong hover:border-ink/40 active:translate-y-px disabled:opacity-50',
  ghost: 'text-ink-soft hover:text-ink hover:bg-ink/5 disabled:opacity-50',
};

const buttonBase =
  'inline-flex items-center justify-center gap-2 rounded-xl px-5 h-12 text-[15px] font-semibold tracking-tight transition-all duration-150 disabled:cursor-not-allowed select-none';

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

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('rounded-2xl border border-line bg-card p-5 sm:p-6', className)}>{children}</div>;
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx('text-[11px] font-semibold uppercase tracking-[0.14em] text-muted', className)}>{children}</p>;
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
      className={cx('w-full overflow-hidden rounded-full bg-ink/[0.07]', size === 'sm' ? 'h-1.5' : 'h-2', className)}
    >
      <div className="h-full rounded-full bg-accent transition-[width] duration-500 ease-out" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function SpeakButton({ text, className }: { text: string; className?: string }) {
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  if (!supported) return null;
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

/** Correct / incorrect banner shown after any answer. */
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
      className={cx(
        'animate-rise rounded-2xl border p-4 sm:p-5',
        correct ? 'border-good/25 bg-good-soft' : 'border-bad/20 bg-bad-soft',
      )}
    >
      <p className={cx('flex items-center gap-2 text-sm font-semibold', correct ? 'text-good' : 'text-bad')}>
        {correct ? <Check /> : <span aria-hidden>✕</span>}
        {label ?? (correct ? 'Correct' : 'Not quite')}
      </p>
      {title && <p className="mt-2 font-serif text-xl font-semibold tracking-tight">{title}</p>}
      {children && <div className="mt-1 text-[15px] leading-relaxed text-ink-soft">{children}</div>}
    </div>
  );
}
