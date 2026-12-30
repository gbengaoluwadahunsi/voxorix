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

      {/* Score Trend Sparkline across recent sessions */}
      {(() => {
        const trend = [...scored].slice(0, 10).reverse();
        if (trend.length < 2) return null;
        const w = 640;
        const h = 110;
        const padX = 16;
        const padY = 14;
        const innerW = w - padX * 2;
        const innerH = h - padY * 2;
        const points = trend.map((s, i) => {
          const x = padX + (i / (trend.length - 1)) * innerW;
          const y = padY + (1 - Math.max(0, Math.min(100, s.score)) / 100) * innerH;
          return { x, y, score: s.score, label: s.date };
        });
        const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
        const areaPath = `${linePath} L${points[points.length - 1].x.toFixed(1)},${(h - padY).toFixed(1)} L${points[0].x.toFixed(1)},${(h - padY).toFixed(1)} Z`;
        const passY = padY + (1 - 65 / 100) * innerH;

        return (
          <div className="border-b border-white/[0.08] py-6">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400">
                Readiness Score Trend · Last {trend.length} Sessions
              </span>
              <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                Dashed line = 65 pass bar
              </span>
            </div>
            <svg viewBox={`0 0 ${w} ${h}`} className="h-28 w-full overflow-visible" role="img" aria-label="Readiness score trend chart">
              <line
                x1={padX}
                y1={passY}
                x2={w - padX}
                y2={passY}
                stroke="currentColor"
                strokeDasharray="4 4"
                className="text-slate-300 dark:text-white/15"
              />
              <path d={areaPath} fill="#10B981" fillOpacity="0.1" />
              <path d={linePath} fill="none" stroke="#10B981" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              {points.map((p, i) => (
                <g key={`${p.label}-${i}`}>
                  <circle cx={p.x} cy={p.y} r="3.5" fill="#10B981" />
                  <title>{`${p.label}: ${p.score}/100`}</title>
                </g>
              ))}
            </svg>
          </div>
        );
      })()}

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
