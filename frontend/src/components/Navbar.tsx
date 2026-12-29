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
    <header className="no-print sticky top-0 z-40 border-b border-white/[0.07] bg-obsidian/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <button
          type="button"
          onClick={() => onNavigate('landing')}
          className="flex items-center gap-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-signal/60 rounded-lg"
        >
          <img src="/assets/voxorix-mark.svg" alt="Voxorix" className="h-8 w-8" />
          <div className="leading-tight">
            <div className="text-sm font-bold tracking-tight text-white">Voxorix</div>
            <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400">
              AI Interview Studio
            </div>
          </div>
        </button>

        <nav className="flex items-center gap-1" aria-label="Primary">
          {navItems.map(({ id, label, icon: Icon }) => {
            const active = route === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onNavigate(id)}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors sm:px-3 sm:text-sm ${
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

        <div className="flex items-center gap-2">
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
            className="inline-flex items-center gap-1.5 rounded-lg bg-signal px-3.5 py-2 text-xs font-bold text-obsidian transition-transform hover:scale-[1.02] active:scale-[0.98] sm:text-sm"
          >
            <Mic2 className="h-3.5 w-3.5" />
            Start Session
          </button>
        </div>
      </div>
    </header>
  );
}
