import { Dumbbell, LayoutDashboard, Library, Settings, TrendingUp } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';

const tabs = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/workouts', label: 'Workouts', icon: Dumbbell, end: true },
  { to: '/exercises', label: 'Exercises', icon: Library, end: true },
  { to: '/progress', label: 'Progress', icon: TrendingUp, end: true },
];

const titles: Record<string, string> = {
  '/': 'Mahabali',
  '/workouts': 'Workouts',
  '/exercises': 'Exercises',
  '/progress': 'Progress',
  '/settings': 'Settings',
};

export function TabLayout() {
  const { pathname } = useLocation();
  const title = titles[pathname] ?? 'Mahabali';

  useEffect(() => {
    document.title = title === 'Mahabali' ? 'Mahabali' : `${title} · Mahabali`;
  }, [title]);

  return (
    <div className="mx-auto flex h-dvh w-full max-w-2xl flex-col bg-canvas md:border-x md:border-line">
      <header className="shrink-0 border-b border-line pt-[env(safe-area-inset-top)]">
        <div className="flex items-end justify-between px-4 pb-3 pt-3">
          <h1 className="text-[1.75rem] leading-none font-semibold tracking-tight">{title}</h1>
          {pathname === '/settings' ? (
            <span className="mb-0.5 h-11 w-11" />
          ) : (
            <NavLink
              to="/settings"
              aria-label="Settings"
              className="mb-0.5 inline-flex h-11 w-11 items-center justify-center rounded-xl text-ink"
            >
              <Settings size={22} strokeWidth={1.75} />
            </NavLink>
          )}
        </div>
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        <Outlet />
      </main>
      <nav aria-label="Primary" className="shrink-0 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md">
        <div className="grid grid-cols-4">
          {tabs.map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.end}
              className={({ isActive }) =>
                `flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium ${isActive ? 'text-accent' : 'text-muted'}`
              }
            >
              <tab.icon size={22} strokeWidth={1.75} />
              {tab.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}

export function EditorShell({
  title,
  onBack,
  backLabel = 'Back',
  trailing,
  footer,
  children,
}: {
  title: string;
  onBack: () => void;
  backLabel?: string;
  trailing?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  useEffect(() => {
    document.title = `${title} · Mahabali`;
  }, [title]);

  return (
    <div className="mx-auto flex h-dvh w-full max-w-2xl flex-col bg-canvas md:border-x md:border-line">
      <header className="shrink-0 border-b border-line pt-[env(safe-area-inset-top)]">
        <div className="grid h-14 grid-cols-[auto_1fr_auto] items-center px-2">
          <button type="button" onClick={onBack} className="h-11 rounded-xl px-3 text-base font-medium text-accent">
            {backLabel}
          </button>
          <h1 className="truncate text-center text-base font-semibold">{title}</h1>
          <div className="flex min-w-11 justify-end">{trailing}</div>
        </div>
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto px-4 py-4">{children}</main>
      {footer ? (
        <div className="shrink-0 border-t border-line bg-canvas px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          {footer}
        </div>
      ) : null}
    </div>
  );
}
