import { ArrowUpRight, Mic2 } from 'lucide-react';
import type { AuthUser, BillingStatus } from '../lib/api';
import { calibratedBandForScore, TRACKS, type SessionRecord } from '../lib/models';

interface DashboardProps {
  sessions: SessionRecord[];
  user?: AuthUser | null;
  billing?: BillingStatus | null;
  onSignIn?: () => void;
  onUpgrade?: () => void;
  onStartNew: (track?: string) => void;
  onOpenReport: (s: SessionRecord) => void;
}

export function Dashboard({ sessions, user, billing, onSignIn, onUpgrade, onStartNew, onOpenReport }: DashboardProps) {
  const scored = sessions.filter((s) => s.score > 0);
  const avg = scored.length ? Math.round(scored.reduce((a, b) => a + b.score, 0) / scored.length) : 0;
  const best = scored.length ? Math.max(...scored.map((s) => s.score)) : 0;
  const band = calibratedBandForScore(avg);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.09] pb-7">
        <div>
          <h1 className="text-3xl font-extrabold tracking-[-0.03em] text-white sm:text-5xl">
            Studio{' '}
            <span className="font-serif font-normal italic text-signal">cockpit.</span>
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Track readiness benchmarks across every simulated loop.
          </p>
          {user ? (
            <div className="mt-2 space-y-1">
              <p className="font-mono text-[10px] uppercase tracking-wider text-signal">
                Cloud sync active · {user.email}
              </p>
              <p className="text-xs text-slate-500">
                {billing?.active ? (
                  <span className="font-semibold text-signal">{billing.plan_name || 'Pro Pilot'} active</span>
                ) : (
                  <>
                    Free plan.{' '}
                    <button
                      type="button"
                      onClick={onUpgrade}
                      className="font-semibold text-signal hover:underline"
                    >
                      Upgrade to {billing?.plan_name || 'Pro Pilot'}
                    </button>
                  </>
                )}
              </p>
            </div>
          ) : (
            <p className="mt-2 text-xs text-slate-500">
              Sessions save on this device.{' '}
              <button
                type="button"
                onClick={onSignIn}
                className="font-semibold text-signal hover:underline"
              >
                Sign in to sync across devices
              </button>
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => onStartNew()}
          className="inline-flex items-center gap-2 rounded-lg bg-ink px-5 py-2.5 text-sm font-semibold text-obsidian transition-opacity hover:opacity-90"
        >
          <Mic2 className="h-4 w-4" />
          New Session
        </button>
      </div>

      {/* Single hairline-divided summary strip */}
      <div className="grid grid-cols-2 divide-y divide-white/[0.08] border-b border-white/[0.08] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="py-6 pr-4 sm:px-6 sm:pl-0">
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400">Average Score</div>
          <div className="tabular-nums mt-2 font-serif text-5xl leading-none text-white">{avg || '—'}</div>
        </div>
        <div className="py-6 pl-4 sm:px-6">
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400">Personal Best</div>
          <div className="tabular-nums mt-2 font-serif text-5xl leading-none text-white">{best || '—'}</div>
        </div>
        <div className="py-6 pr-4 sm:px-6">
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400">Sessions</div>
          <div className="tabular-nums mt-2 font-serif text-5xl leading-none text-white">{sessions.length}</div>
        </div>
        <div className="py-6 pl-4 sm:px-6 sm:pr-0">
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400">Readiness Band</div>
          <div className="mt-3 text-sm font-bold text-white">{band.label}</div>
          <div className="mt-1 font-mono text-[10px] uppercase tracking-wider text-slate-400">{band.percentile}</div>
        </div>
      </div>

      {/* Two-column lower workspace */}
      <div className="mt-10 grid gap-10 lg:grid-cols-[1.4fr_1fr] lg:gap-14">
        {/* Session Ledger */}
        <div>
          <h2 className="mb-4 font-mono text-[11px] uppercase tracking-[0.14em] text-slate-400">
            Recent Sessions
          </h2>
          {sessions.length === 0 ? (
            <div className="border-y border-white/[0.08] py-12">
              <p className="text-sm text-slate-400">
                No completed loops yet. Run your first session to capture your baseline readiness score.
              </p>
              <button
                type="button"
                onClick={() => onStartNew()}
                className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-white underline underline-offset-4 hover:text-signal"
              >
                Start first session
                <ArrowUpRight className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
              {sessions.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onOpenReport(s)}
                  className="group flex w-full items-center justify-between gap-4 py-4 text-left transition-colors hover:bg-surface/60 sm:px-2"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-white">
                      {s.role}
                      {s.companyName ? <span className="font-normal text-slate-400"> · {s.companyName}</span> : null}
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-slate-500">
                      {TRACKS.find((t) => t.id === s.track)?.title || s.track} · {s.answered}/{s.total} · {s.date}
                      {s.questions.length === 0 ? ' · Cloud' : ''}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="tabular-nums font-serif text-2xl text-white">{s.score}</span>
                    <ArrowUpRight className="h-4 w-4 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-white" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Quick Drills */}
        <div>
          <h2 className="mb-4 font-mono text-[11px] uppercase tracking-[0.14em] text-slate-400">
            Jump into a drill
          </h2>
          <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
            {TRACKS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onStartNew(t.id)}
                className="group flex w-full items-center justify-between gap-3 py-4 text-left transition-colors hover:bg-surface/60 sm:px-2"
              >
                <div>
                  <div className="text-sm font-bold text-white">{t.title}</div>
                  <div className="mt-0.5 text-xs text-slate-400">{t.category}</div>
                </div>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-500 group-hover:text-signal" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
