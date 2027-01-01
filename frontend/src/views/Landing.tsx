import { useState } from 'react';
import { ArrowRight, ArrowUpRight, BarChart3, CheckCircle2, Mic2, Play, ShieldCheck, Users } from 'lucide-react';
import { INTERVIEWERS, TRACKS } from '../lib/models';
import { Waveform } from '../components/Waveform';
import type { Route } from '../components/Navbar';

interface LandingProps {
  onNavigate: (r: Route) => void;
  onQuickTrack: (trackId: string) => void;
}

const PREVIEW_PROMPTS: Record<string, { track: string; prompt: string; scores: [string, number][] }> = {
  maya: {
    track: 'Enterprise Sales Drills',
    prompt: '“Your champion says: ‘We already have an internal tool and no budget.’ Walk me through your next 30 seconds.”',
    scores: [
      ['Clarity', 88],
      ['Structure', 84],
      ['Evidence', 79],
    ],
  },
  jonas: {
    track: 'Enterprise Sales Drills',
    prompt: '“A stalled enterprise deal goes dark two weeks before quarter-end. What exact lever do you pull?”',
    scores: [
      ['Relevance', 91],
      ['Evidence', 86],
      ['Conciseness', 82],
    ],
  },
  sophia: {
    track: 'Investor Pitch Defense',
    prompt: '“If a hyperscaler copies your core workflow in six months, what keeps customers paying you?”',
    scores: [
      ['Clarity', 85],
      ['Relevance', 89],
      ['Evidence', 83],
    ],
  },
};

const PRESSURE_TESTS = [
  {
    badge: 'DISCOVERY',
    title: 'No-budget objection',
    desc: 'Turn “we already have a tool” into a quantified cost-of-inaction conversation.',
  },
  {
    badge: 'PROCUREMENT',
    title: 'Security & discount pushback',
    desc: 'Hold value and price under procurement pressure without stalling the deal.',
  },
  {
    badge: 'PIPELINE',
    title: 'Champion goes dark',
    desc: 'Re-thread a stalled deal before quarter-end with a specific next lever.',
  },
];

export function Landing({ onNavigate, onQuickTrack }: LandingProps) {
  const [activeId, setActiveId] = useState<'maya' | 'jonas' | 'sophia'>('jonas');
  const activePersona = INTERVIEWERS.find((p) => p.id === activeId) || INTERVIEWERS[1];
  const preview = PREVIEW_PROMPTS[activeId];

  const featuredTracks = TRACKS;

  return (
    <div className="relative overflow-hidden">
      {/* Editorial Split Hero */}
      <section className="mx-auto max-w-6xl px-4 pb-14 pt-8 sm:px-6 sm:pb-20 sm:pt-14 lg:pt-20">
        <div className="grid items-center gap-10 lg:grid-cols-[1.08fr_1fr] lg:gap-12">
          {/* Left: Editorial Copy */}
          <div className="animate-enter">
            <div className="inline-flex items-center gap-2 border-l-2 border-signal pl-3 font-mono text-[11px] uppercase tracking-[0.14em] text-slate-400">
              Voxorix · Live 3-Person Panel for Revenue &amp; Fundraising
            </div>

            <h1 className="mt-5 text-[2.45rem] font-extrabold leading-[1.03] tracking-[-0.03em] text-white sm:text-6xl lg:text-[4.15rem]">
              High-stakes sales and pitch rooms,{' '}
              <span className="font-serif text-[1.12em] font-normal italic tracking-[-0.01em] text-signal">
                rehearsed
              </span>{' '}
              before they count.
            </h1>

            <p className="mt-5 max-w-xl text-sm leading-relaxed text-slate-400 sm:text-base lg:text-[17px]">
              Face a coordinated 3-persona panel built for enterprise sellers and founders. It pressure-tests
              objections, challenges weak claims, and asks follow-ups aloud—benchmarking every answer against
              calibrated pass/fail bars.
            </p>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={() => onNavigate('setup')}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-signal px-6 py-3.5 text-sm font-bold text-obsidian transition-transform hover:scale-[1.015] active:scale-[0.985] sm:w-auto"
              >
                <Mic2 className="h-4 w-4" />
                Launch Live Session
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/[0.14] bg-surface px-5 py-3.5 text-sm font-semibold text-white transition-colors hover:border-signal/50 sm:w-auto"
              >
                <BarChart3 className="h-4 w-4 text-slate-400" />
                Open Studio
              </button>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-white/[0.08] pt-5 font-mono text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-signal" />
                Spoken Follow-Up Pressure
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-signal" />
                5-Axis Calibrated Rubric
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-signal" />
                Pace, Filler &amp; Pause Analytics
              </span>
            </div>
          </div>

          {/* Right: Interactive Live 3-Person Panel Stage Preview */}
          <div className="stage-frame animate-enter relative overflow-hidden rounded-3xl p-4 shadow-2xl sm:p-5">
            <div className="flex items-center justify-between gap-2 pb-3.5">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.05] px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Live Panel Preview
              </div>
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate-400">
                {preview.track}
              </span>
            </div>

            {/* Active speaker portrait */}
            <div className="relative overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0b1018]">
              <img
                src={activePersona.avatar}
                alt={activePersona.name}
                className="aspect-[16/10] w-full object-cover object-top transition-opacity duration-300 sm:aspect-[16/11]"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090c12] via-[#090c12]/25 to-transparent" />

              <div className="absolute inset-x-0 bottom-0 p-4">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <div className="text-base font-bold text-white sm:text-lg">{activePersona.name}</div>
                    <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate-300">
                      {activePersona.title} · {activePersona.style}
                    </div>
                  </div>
                  <div className="w-24 sm:w-28">
                    <Waveform active color={activePersona.accent} />
                  </div>
                </div>
              </div>
            </div>

            {/* Prompt bubble */}
            <p className="mt-3.5 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 py-3 text-xs leading-relaxed text-slate-200 sm:text-[13px]">
              {preview.prompt}
            </p>

            {/* Sample calibrated metrics */}
            <div className="mt-3 grid grid-cols-3 gap-2">
              {preview.scores.map(([label, val]) => (
                <div key={label} className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2">
                  <div className="font-mono text-[9px] uppercase tracking-wider text-slate-400">{label}</div>
                  <div className="tabular-nums mt-0.5 text-lg font-extrabold text-white">{val}</div>
                </div>
              ))}
            </div>

            {/* Clickable 3-person panel switcher */}
            <div className="mt-3.5 grid grid-cols-3 gap-2">
              {INTERVIEWERS.map((p) => {
                const selected = p.id === activeId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setActiveId(p.id)}
                    className={`flex items-center gap-2 rounded-xl border p-2 text-left transition-all ${
                      selected
                        ? 'border-emerald-400/60 bg-emerald-400/10'
                        : 'border-white/[0.08] bg-white/[0.02] hover:border-white/25'
                    }`}
                  >
                    <img
                      src={p.avatar}
                      alt={p.name}
                      className="h-7 w-7 shrink-0 rounded-full object-cover object-top"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-[11px] font-bold text-white">{p.name.split(' ')[0]}</div>
                      <div className="truncate font-mono text-[8px] uppercase tracking-wider text-slate-400">
                        {selected ? 'Speaking' : 'Switch'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Bento Tracks Showcase */}
      <section className="border-t border-white/[0.07] py-14 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mb-8 flex flex-col justify-between gap-3 sm:mb-10 sm:flex-row sm:items-end">
            <div>
              <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-signal">Two Focused Rooms</div>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-white sm:text-4xl">
                Built for the rooms where revenue is won or lost.
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('setup')}
              className="inline-flex items-center gap-1 text-sm font-semibold text-white hover:text-signal"
            >
              Configure your room
              <ArrowUpRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {featuredTracks.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onQuickTrack(t.id)}
                className="studio-surface panel-lift group flex flex-col justify-between rounded-3xl p-6 text-left sm:p-8"
              >
                <div className="flex items-center justify-between gap-3">
                  <span
                    className="rounded-full px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.14em]"
                    style={{ backgroundColor: `${t.accent}1A`, color: t.accent }}
                  >
                    {t.category} · {t.badge}
                  </span>
                  <ArrowUpRight className="h-5 w-5 text-slate-400 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-signal" />
                </div>
                <div className="mt-8">
                  <h3 className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">{t.title}</h3>
                  <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-400">{t.desc}</p>
                </div>
                <div className="mt-6 inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-signal">
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Start drill
                </div>
              </button>
            ))}
          </div>

          <div className="mt-10 mb-4 font-mono text-[11px] uppercase tracking-[0.14em] text-slate-400">
            What the panel pressure-tests
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {PRESSURE_TESTS.map((item) => (
              <div key={item.badge} className="studio-surface rounded-2xl p-5">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-signal">
                  {item.badge}
                </span>
                <h3 className="mt-4 text-base font-bold text-white">{item.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Calibrated Benchmark Scale */}
      <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 sm:pb-24">
        <div className="studio-surface rounded-3xl p-6 sm:p-10">
          <div className="grid gap-8 lg:grid-cols-[1fr_1.15fr] lg:items-center">
            <div>
              <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-signal">Calibrated Scoring</div>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                Know whether you clear the bar—not just how it sounded.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-400">
                Every session grades Clarity, Relevance, Structure, Evidence, and Conciseness against calibrated
                readiness thresholds—plus speaking pace, filler words, pause pressure, spoken follow-ups, and STAR rewrites.
              </p>

              <div className="mt-6 grid grid-cols-2 gap-4 border-t border-white/[0.08] pt-5 text-xs">
                <div className="flex items-start gap-2.5">
                  <Users className="mt-0.5 h-4 w-4 shrink-0 text-signal" />
                  <div>
                    <div className="font-bold text-white">Revenue Teams</div>
                    <div className="text-slate-400">Weekly deal and pitch rehearsal loops.</div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-indigoPulse" />
                  <div>
                    <div className="font-bold text-white">Exportable Audits</div>
                    <div className="text-slate-400">PDF &amp; JSON session transcripts.</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              {[
                { range: '82 – 100', label: 'Offer-Ready · Top Decile', desc: 'Crisp pacing, explicit ownership, quantified delta.', color: '#10B981', pct: 92 },
                { range: '65 – 81', label: 'Competitive · Pass Threshold', desc: 'Solid structure and relevance; sharpen one tradeoff.', color: '#6E7BFF', pct: 74 },
                { range: '0 – 64', label: 'Developing · Needs Calibration', desc: 'Anchor answers with concrete metrics and decisions.', color: '#F59E0B', pct: 46 },
              ].map((b) => (
                <div key={b.label} className="rounded-2xl border border-white/[0.08] bg-obsidian p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-bold text-white">{b.label}</span>
                    <span className="tabular-nums font-mono text-[11px] font-semibold" style={{ color: b.color }}>
                      {b.range}
                    </span>
                  </div>
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                    <div className="h-full rounded-full" style={{ width: `${b.pct}%`, backgroundColor: b.color }} />
                  </div>
                  <p className="mt-2 text-xs text-slate-400">{b.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
