import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { content } from '../content';
import { cx } from './ui';

const NAV = [
  { to: '/', label: 'Home', icon: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1v-9.5Z' },
  { to: '/learn', label: 'Learn', icon: 'M4 19.5V5a2 2 0 0 1 2-2h14v16H6.5A2.5 2.5 0 0 0 4 21.5v-2ZM20 19v3H6.5' },
  { to: '/review', label: 'Review', icon: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5' },
  { to: '/play', label: 'Quick Play', icon: 'M13 2 4 14h7l-1 8 9-12h-7l1-8Z' },
  { to: '/map', label: 'Map', icon: 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2ZM9 4v14M15 6v14' },
  { to: '/progress', label: 'Progress', icon: 'M5 20v-8M12 20V5M19 20v-5M3 20h18' },
];

/** App chrome: top bar on desktop, tab bar on mobile. Sessions render without it (focus mode). */
export function Layout() {
  // Home uses the full 12-column page; other screens keep a reading measure.
  const path = useLocation().pathname;
  const wide =
    path === '/' || path.endsWith('/results') || path.startsWith('/learn/roots') || ['/map', '/review', '/play', '/progress', '/welcome'].includes(path);
  return (
    <div className="min-h-dvh">
      {/* The running head: wordmark left, navigation right, an ink rule beneath. */}
      <header className="sticky top-0 z-30 bg-paper/90 backdrop-blur-md">
        <div
          className={cx(
            'mx-4 flex h-16 items-end justify-between border-b border-ink pb-3 sm:mx-6',
            // Wide pages keep their side margins until the window is wider than the page.
            wide ? 'xl:mx-auto xl:max-w-[1200px]' : 'lg:mx-auto lg:max-w-4xl',
          )}
        >
          <NavLink to="/" className="font-display text-[1.375rem] leading-none">
            Word Power
          </NavLink>
          <div className="flex items-end gap-4 sm:gap-7">
            <nav className="hidden gap-5 sm:flex lg:gap-7" aria-label="Main">
              {NAV.map((n) => (
                <NavLink
                  key={n.to}
                  to={n.to}
                  end={n.to === '/'}
                  className={({ isActive }) =>
                    cx(
                      'relative font-sans text-[0.875rem] font-medium transition-colors',
                      isActive ? 'text-ink after:absolute after:inset-x-0 after:-bottom-[13px] after:h-[2px] after:bg-accent' : 'text-muted hover:text-ink',
                    )
                  }
                >
                  {n.label}
                </NavLink>
              ))}
            </nav>
            <span className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted sm:hidden">{content.book.author}</span>
            <NavLink
              to="/settings"
              aria-label="Settings"
              title="Settings"
              className={({ isActive }) => cx('-m-3 p-3 transition-colors', isActive ? 'text-accent' : 'text-muted hover:text-ink')}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden>
                <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
                <circle cx="15" cy="7" r="2" />
                <circle cx="9" cy="17" r="2" />
              </svg>
            </NavLink>
          </div>
        </div>
      </header>
      <main className={cx('mx-auto px-4 pb-36 pt-9 sm:px-6 sm:pt-12 lg:pb-24', wide ? 'max-w-[1248px] lg:pt-16' : 'max-w-4xl')}>
        <Outlet />
      </main>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-ink bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md sm:hidden"
      >
        <div className="grid grid-cols-6">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.to === '/'}
              className={({ isActive }) =>
                cx(
                  'relative flex flex-col items-center gap-1 py-2.5 font-sans text-[0.625rem] font-medium transition-colors',
                  isActive ? 'text-ink after:absolute after:top-0 after:h-[2px] after:w-8 after:bg-accent' : 'text-muted',
                )
              }
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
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
