import { CreditCard, LayoutDashboard, Mic2, Moon, Sparkles, Sun } from 'lucide-react';
import type { AuthUser, BillingStatus, GatewayHealth } from '../lib/api';

export type Route =
  | 'landing'
  | 'setup'
  | 'interview'
  | 'dashboard'
  | 'report'
  | 'billing'
  | 'architecture'
  | 'settings'
  | 'privacy'
  | 'terms'
  | 'verify-email'
  | 'magic-link'
  | 'reset-password';

interface NavbarProps {
  route: Route;
  onNavigate: (r: Route) => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  health?: GatewayHealth;
  user?: AuthUser | null;
  billing?: BillingStatus | null;
  onSignIn?: () => void;
  onSignOut?: () => void;
}

export function Navbar({ route, onNavigate, theme, onToggleTheme, user, billing, onSignIn, onSignOut }: NavbarProps) {
  const navItems: Array<{ id: Route; label: string }> = [
    { id: 'landing', label: 'Overview' },
    { id: 'setup', label: 'Practice' },
    { id: 'dashboard', label: 'Studio' },
    { id: 'billing', label: 'Pricing' },
  ];

  return (
    <>
      <header className="no-print sticky top-0 z-40 border-b border-white/[0.08] bg-obsidian/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:h-16 sm:px-6">
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            className="flex shrink-0 items-center gap-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-signal/50"
          >
            <img src="/assets/voxorix-mark.svg" alt="Voxorix" className="h-7 w-7" />
            <span className="text-[15px] font-bold tracking-[-0.02em] text-white">Voxorix</span>
          </button>

          <nav className="hidden h-full items-center gap-7 md:flex" aria-label="Primary">
            {navItems.map(({ id, label }) => {
              const active =
                route === id ||
                (id === 'setup' && route === 'interview') ||
                (id === 'dashboard' && route === 'report');
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onNavigate(id)}
                  className={`relative flex h-full items-center text-[13px] font-medium transition-colors ${
                    active ? 'text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {label}
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-[1.5px] bg-ink" />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.12] text-slate-400 transition-colors hover:border-white/30 hover:text-white"
            >
              {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>

            {user ? (
              <div className="flex items-center gap-2">
                {billing?.active && (
                  <span className="hidden rounded-full border border-signal/40 bg-signal/10 px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider text-signal sm:inline">
                    Pro
                  </span>
                )}
                <span className="hidden max-w-[120px] truncate font-mono text-[10px] uppercase tracking-wider text-slate-400 md:inline">
                  {user.name || user.email}
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('settings')}
                  className="inline-flex h-8 items-center rounded-lg border border-white/[0.12] px-3 text-xs font-semibold text-slate-300 transition-colors hover:border-white/30 hover:text-white"
                >
                  Settings
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex h-8 items-center rounded-lg border border-white/[0.12] px-3 text-xs font-semibold text-slate-300 transition-colors hover:border-white/30 hover:text-white"
                >
                  Sign out
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex h-8 items-center rounded-lg border border-white/[0.12] px-3 text-xs font-semibold text-slate-300 transition-colors hover:border-white/30 hover:text-white"
              >
                Sign in
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigate('setup')}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-ink px-3.5 text-xs font-semibold text-obsidian transition-opacity hover:opacity-90 sm:h-9 sm:px-4"
            >
              <span className="hidden sm:inline">Start Session</span>
              <span className="sm:hidden">Start</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile bottom tab bar */}
      <nav
        aria-label="Mobile Navigation"
        className="no-print fixed bottom-0 left-0 right-0 z-40 border-t border-white/[0.08] bg-obsidian/95 backdrop-blur-md md:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="grid grid-cols-4">
          {[
            { id: 'landing' as Route, label: 'Overview', icon: Sparkles, active: route === 'landing' },
            { id: 'setup' as Route, label: 'Practice', icon: Mic2, active: route === 'setup' || route === 'interview' },
            { id: 'dashboard' as Route, label: 'Studio', icon: LayoutDashboard, active: route === 'dashboard' || route === 'report' },
            { id: 'billing' as Route, label: 'Pricing', icon: CreditCard, active: route === 'billing' },
          ].map(({ id, label, icon: Icon, active }) => (
            <button
              key={id}
              type="button"
              onClick={() => onNavigate(id)}
              className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors ${
                active ? 'text-white' : 'text-slate-500'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </nav>
    </>
  );
}
