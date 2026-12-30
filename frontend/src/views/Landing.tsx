import { ArrowRight, Award, BarChart3, Mic2, ShieldCheck, Sparkles, Users } from 'lucide-react';
import { INTERVIEWERS, TRACKS } from '../lib/models';
import type { Route } from '../components/Navbar';

interface LandingProps {
  onNavigate: (r: Route) => void;
  onQuickTrack: (trackId: string) => void;
}

export function Landing({ onNavigate, onQuickTrack }: LandingProps) {
  return (
    <div className="relative overflow-hidden">
      <div className="studio-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black,transparent_75%)]" />
      <div className="pointer-events-none absolute left-1/2 top-0 h-[420px] w-[720px] -translate-x-1/2 rounded-full bg-signal/[0.08] blur-[120px]" />

      {/* Hero */}
      <section className="relative mx-auto max-w-6xl px-4 pb-12 pt-10 sm:px-6 sm:pb-20 sm:pt-20 lg:pt-24">
        <div className="animate-enter mx-auto max-w-3xl text-center">
          <div className="mb-5 inline-flex max-w-full items-center gap-1.5 rounded-full border border-signal/25 bg-signal/[0.08] px-3 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-signal sm:mb-6 sm:gap-2 sm:px-3.5 sm:text-[11px] sm:tracking-[0.14em]">
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Real-Time AI Interview &amp; Executive Coaching</span>
          </div>

          <h1 className="text-3xl font-extrabold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-6xl">
            Practice high-stakes conversations at{' '}
            <span className="bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-600 bg-clip-text text-transparent dark:from-signal dark:via-emerald-300 dark:to-indigoPulse">
              real-world speed.
            </span>
          </h1>

          <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-slate-400 sm:mt-6 sm:text-base lg:text-lg">
            Built for institutions, revenue teams, and high-stakes candidates—Voxorix delivers live 3-person
            panel simulations, calibrated pass/fail readiness scoring, and niche vertical drills beyond generic chat.
          </p>

          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => onNavigate('setup')}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-signal px-6 py-3.5 text-sm font-bold text-obsidian transition-transform hover:scale-[1.02] active:scale-[0.98] sm:w-auto"
            >
              <Mic2 className="h-4 w-4" />
              Launch Mock Interview
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/[0.12] bg-surface/80 px-6 py-3.5 text-sm font-semibold text-slate-100 transition-colors hover:border-white/25 hover:bg-elevated sm:w-auto"
            >
              <BarChart3 className="h-4 w-4 text-signal" />
              Open Studio Dashboard
            </button>
          </div>
        </div>

        {/* Metrics Strip */}
        <div className="animate-enter mt-10 grid grid-cols-2 gap-3 sm:mt-16 lg:grid-cols-4">
          {[
            { label: 'Panel Turnaround', value: '<400ms', sub: 'Live 3-persona handoffs & probes' },
            { label: 'Calibrated Rubric', value: '5-Axis', sub: 'Mapped to real pass/fail bars' },
            { label: 'B2B & Verticals', value: '6 Tracks', sub: 'Sales, Boards, Pitch, Cohorts' },
            { label: 'Deployment', value: 'Teams & Pro', sub: 'Individual & institutional cohorts' },
          ].map((m) => (
            <div key={m.label} className="glass-panel rounded-2xl p-4 sm:p-5">
              <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate-400">{m.label}</div>
              <div className="tabular-nums mt-1.5 text-xl font-extrabold tracking-tight text-white sm:mt-2 sm:text-2xl">{m.value}</div>
              <div className="mt-1 text-[11px] leading-snug text-slate-500 sm:text-xs">{m.sub}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Tracks */}
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="mb-8 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-signal">Practice Tracks</div>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Built for technical loops, pitches, and leadership.
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="text-sm font-semibold text-slate-300 transition-colors hover:text-signal"
          >
            Open Studio Dashboard →
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {TRACKS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onQuickTrack(t.id)}
              className="glass-panel panel-lift group rounded-2xl p-6 text-left"
            >
              <div className="flex items-center justify-between">
                <span
                  className="rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider"
                  style={{ backgroundColor: `${t.accent}1A`, color: t.accent }}
                >
                  {t.badge}
                </span>
                <ArrowRight className="h-4 w-4 text-slate-500 transition-transform group-hover:translate-x-1 group-hover:text-white" />
              </div>
              <h3 className="mt-4 text-lg font-bold text-white">{t.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{t.desc}</p>
            </button>
          ))}
        </div>
      </section>

      {/* Interviewer Panel */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="mb-8">
          <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-indigoPulse">AI Interview Panel</div>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Three distinct executive personas. Single or panel mode.
          </h2>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {INTERVIEWERS.map((p) => (
            <div key={p.id} className="glass-panel rounded-2xl p-5">
              <div className="flex items-center gap-4">
                <img
                  src={p.avatar}
                  alt={p.name}
                  className="h-14 w-14 rounded-full border border-white/[0.14] object-cover object-top"
                />
                <div>
                  <div className="text-base font-bold text-white">{p.name}</div>
                  <div className="text-xs text-slate-400">{p.title}</div>
                  <div className="mt-1 inline-block font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                    {p.style}
                  </div>
                </div>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-slate-400">{p.bio}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Value props */}
      <section className="mx-auto max-w-6xl px-4 pb-16 pt-4 sm:px-6 sm:pb-24 sm:pt-6">
        <div className="glass-panel rounded-3xl p-5 sm:p-8 lg:p-10">
          <div className="grid gap-8 lg:grid-cols-3">
            <div>
              <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-signal/10 text-signal">
                <Users className="h-5 w-5" />
              </div>
              <h3 className="text-lg font-bold text-white">Live 3-Person Panel Handoffs</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                Unlike single-bot chat wrappers, Voxorix runs a coordinated 3-persona panel that hands off, probes tradeoffs, and challenges weak claims in real time.
              </p>
            </div>
            <div>
              <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigoPulse/15 text-indigoPulse">
                <Award className="h-5 w-5" />
              </div>
              <h3 className="text-lg font-bold text-white">B2B, Boards &amp; Cohort Readiness</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                Purpose-built tracks for enterprise sales objection drills, medical/legal oral boards, investor pitch defense, and university cohort benchmarking.
              </p>
            </div>
            <div>
              <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-sky-400/15 text-sky-400">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <h3 className="text-lg font-bold text-white">Calibrated Pass/Fail Benchmarks</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                Scores map directly to calibrated readiness bands—Offer-Ready, Competitive, or Developing—so teams and candidates know where they stand.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
