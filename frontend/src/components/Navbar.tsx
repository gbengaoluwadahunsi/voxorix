import { LayoutDashboard, Mic2, Moon, Sparkles, Sun } from 'lucide-react';
import type { GatewayHealth } from '../lib/api';

export type Route = 'landing' | 'setup' | 'interview' | 'dashboard' | 'report' | 'architecture';

interface NavbarProps {
  route: Route;
  onNavigate: (r: Route) => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  health?: GatewayHealth;
}

export function Navbar({ route, onNavigate, theme, onToggleTheme }: NavbarProps) {
  const navItems: Array<{ id: Route; label: string; icon: typeof Sparkles }> = [
    { id: 'landing', label: 'Overview', icon: Sparkles },
    { id: 'dashboard', label: 'Studio', icon: LayoutDashboard },
  ];

  return (
    <>
      <header className="no-print sticky top-0 z-40 border-b border-white/[0.07] bg-obsidian/80 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-4 sm:h-16 sm:px-6">
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            className="flex shrink-0 items-center gap-2 rounded-lg text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-signal/60 sm:gap-2.5"
          >
            <img src="/assets/voxorix-mark.svg" alt="Voxorix" className="h-7 w-7 sm:h-8 sm:w-8" />
            <div className="leading-tight">
              <div className="text-sm font-bold tracking-tight text-white">Voxorix</div>
              <div className="hidden font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400 sm:block">
                AI Interview Studio
              </div>
            </div>
          </button>

          {/* Desktop & tablet inline nav */}
          <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
            {navItems.map(({ id, label, icon: Icon }) => {
              const active = route === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onNavigate(id)}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                    active
                      ? 'bg-slate-900/[0.08] text-slate-900 dark:bg-white/[0.08] dark:text-white'
                      : 'text-slate-600 hover:bg-slate-900/[0.04] hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.04] dark:hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.1] bg-surface text-slate-300 transition-colors hover:border-signal/50 hover:text-white"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => onNavigate('setup')}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-signal px-3 text-xs font-bold text-obsidian transition-transform hover:scale-[1.02] active:scale-[0.98] sm:px-3.5 sm:text-sm"
            >
              <Mic2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Start Session</span>
              <span className="sm:hidden">Start</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile bottom tab bar */}
      <nav
        aria-label="Mobile Navigation"
        className="no-print fixed bottom-0 left-0 right-0 z-40 border-t border-white/[0.08] bg-obsidian/95 backdrop-blur-xl md:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="grid grid-cols-3">
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors ${
              route === 'landing' ? 'text-signal' : 'text-slate-400'
            }`}
          >
            <Sparkles className="h-4 w-4" />
            <span>Overview</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('setup')}
            className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors ${
              route === 'setup' || route === 'interview' ? 'text-signal' : 'text-slate-400'
            }`}
          >
            <Mic2 className="h-4 w-4" />
            <span>Practice</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors ${
              route === 'dashboard' || route === 'report' ? 'text-signal' : 'text-slate-400'
            }`}
          >
            <LayoutDashboard className="h-4 w-4" />
            <span>Studio</span>
          </button>
        </div>
      </nav>
    </>
  );
}
