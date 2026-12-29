import { ArrowRight, BarChart3, Clock, Mic2, TrendingUp } from 'lucide-react';
import { calibratedBandForScore, TRACKS, type SessionRecord } from '../lib/models';
import { ScoreGauge } from '../components/ScoreGauge';

interface DashboardProps {
  sessions: SessionRecord[];
  onStartNew: (track?: string) => void;
  onOpenReport: (s: SessionRecord) => void;
}

export function Dashboard({ sessions, onStartNew, onOpenReport }: DashboardProps) {
  const scored = sessions.filter((s) => s.score > 0);
  const avg = scored.length ? Math.round(scored.reduce((a, b) => a + b.score, 0) / scored.length) : 0;
  const best = scored.length ? Math.max(...scored.map((s) => s.score)) : 0;
  const band = calibratedBandForScore(avg);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-signal">Studio Dashboard</div>
          <h1 className="mt-1.5 text-3xl font-extrabold tracking-tight text-white">Your readiness cockpit</h1>
        </div>
        <button
          type="button"
          onClick={() => onStartNew()}
          className="inline-flex items-center gap-2 rounded-xl bg-signal px-5 py-2.5 text-sm font-bold text-obsidian hover:scale-[1.02]"
        >
          <Mic2 className="h-4 w-4" />
          New Session
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid gap-4 md:grid-cols-[auto_1fr_1fr_1fr]">
        <div className="glass-panel flex items-center justify-center rounded-2xl p-6">
          <ScoreGauge score={avg} size={120} label="Avg Score" />
        </div>
        <div className="glass-panel rounded-2xl p-6">
          <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-slate-400">
            <BarChart3 className="h-4 w-4 text-signal" />
            Completed
          </div>
          <div className="tabular-nums mt-4 text-4xl font-extrabold text-white">{sessions.length}</div>
          <div className="mt-1 text-xs text-slate-400">Recorded mock loops</div>
        </div>
        <div className="glass-panel rounded-2xl p-6">
          <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-slate-400">
            <TrendingUp className="h-4 w-4 text-indigoPulse" />
            Personal Best
          </div>
          <div className="tabular-nums mt-4 text-4xl font-extrabold text-white">{best || '—'}</div>
          <div className="mt-1 text-xs text-slate-400">Peak 5-axis rubric score</div>
        </div>
        <div className="glass-panel rounded-2xl p-6">
          <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-slate-400">
            <Clock className="h-4 w-4 text-sky-400" />
            Calibration Band
          </div>
          <div className="mt-4 text-lg font-bold text-white">{band.label}</div>
          <button
            type="button"
            onClick={() => onStartNew('sales_enablement')}
            className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-signal hover:underline"
          >
            Try Enterprise Sales Drill <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Quick tracks */}
      <div className="mt-10">
        <h2 className="mb-4 text-lg font-bold text-white">Quick launch</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {TRACKS.slice(0, 3).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onStartNew(t.id)}
              className="glass-panel panel-lift flex items-center justify-between rounded-2xl p-5 text-left"
            >
              <div>
                <div className="text-sm font-bold text-white">{t.title}</div>
                <div className="mt-1 text-xs text-slate-400">{t.desc}</div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-signal" />
            </button>
          ))}
        </div>
      </div>

      {/* History */}
      <div className="mt-10">
        <h2 className="mb-4 text-lg font-bold text-white">Session history</h2>
        {sessions.length === 0 ? (
          <div className="glass-panel rounded-2xl p-10 text-center">
            <p className="text-sm text-slate-400">
              No completed sessions yet. Launch your first mock interview to generate your baseline 5-axis report.
            </p>
            <button
              type="button"
              onClick={() => onStartNew()}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-signal px-5 py-2.5 text-sm font-bold text-obsidian"
            >
              Start First Session
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {sessions.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onOpenReport(s)}
                className="glass-panel panel-lift flex w-full flex-wrap items-center justify-between gap-4 rounded-2xl p-5 text-left"
              >
                <div>
                  <div className="text-sm font-bold text-white">
                    {s.role}
                    {s.companyName ? <span className="text-slate-400"> · {s.companyName}</span> : null}
                  </div>
                  <div className="mt-1 font-mono text-[11px] uppercase tracking-wider text-slate-400">
                    {TRACKS.find((t) => t.id === s.track)?.title || s.track} · {s.answered}/{s.total} answered · {s.date}
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <span className="tabular-nums rounded-lg bg-signal/10 px-3 py-1 font-mono text-sm font-bold text-signal">
                    {s.score}/100
                  </span>
                  <ArrowRight className="h-4 w-4 text-slate-400" />
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
