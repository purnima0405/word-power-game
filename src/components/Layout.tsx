import { NavLink, Outlet } from 'react-router-dom';
import { content } from '../content';
import { cx } from './ui';

const NAV = [
  { to: '/', label: 'Home', icon: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1v-9.5Z' },
  { to: '/learn', label: 'Learn', icon: 'M4 19.5V5a2 2 0 0 1 2-2h14v16H6.5A2.5 2.5 0 0 0 4 21.5v-2ZM20 19v3H6.5' },
  { to: '/review', label: 'Review', icon: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5' },
  { to: '/play', label: 'Quick Play', icon: 'M13 2 4 14h7l-1 8 9-12h-7l1-8Z' },
  { to: '/map', label: 'Map', icon: 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2ZM9 4v14M15 6v14' },
];

/** App chrome: top bar on desktop, tab bar on mobile. Sessions render without it (focus mode). */
export function Layout() {
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-line/70 bg-paper/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4 sm:px-6">
          <NavLink to="/" className="font-serif text-lg font-semibold tracking-tight">
            Word Power<span className="text-accent">.</span>
          </NavLink>
          <nav className="hidden gap-1 sm:flex" aria-label="Main">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.to === '/'}
                className={({ isActive }) =>
                  cx('rounded-lg px-3 py-1.5 text-sm font-medium transition', isActive ? 'bg-ink/[0.06] text-ink' : 'text-muted hover:text-ink')
                }
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
          <span className="text-xs text-muted sm:hidden">{content.book.author}</span>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-4 pb-32 pt-8 sm:px-6 sm:pt-12">
        <Outlet />
      </main>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md sm:hidden"
      >
        <div className="grid grid-cols-5">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.to === '/'}
              className={({ isActive }) =>
                cx('flex flex-col items-center gap-1 py-2.5 text-[10.5px] font-medium transition', isActive ? 'text-accent' : 'text-muted')
              }
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d={n.icon} />
              </svg>
              {n.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
