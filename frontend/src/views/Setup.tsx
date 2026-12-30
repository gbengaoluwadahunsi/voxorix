import { useState } from 'react';
import { ArrowLeft, ArrowRight, Mic2, Users } from 'lucide-react';
import { INTERVIEWERS, ROLES, TRACKS } from '../lib/models';

export interface SessionConfig {
  track: string;
  role: string;
  companyName: string;
  difficulty: string;
  length: 'quick' | 'standard';
  style: string;
  mode: 'SINGLE' | 'PANEL';
  context: string;
}

interface SetupProps {
  initialTrack?: string;
  onBack: () => void;
  onStart: (cfg: SessionConfig) => void;
}

const DEFAULT_ROLE_FOR_TRACK: Record<string, string> = {
  technical: 'Software Engineer',
  sales_enablement: 'Enterprise Account Executive',
  pitch: 'Founder / Pitch',
  oral_boards: 'Medical / Legal Candidate',
  crisis_comms: 'Executive / Spokesperson',
  cohort_readiness: 'Cohort Graduate',
};

export function Setup({ initialTrack = 'technical', onBack, onStart }: SetupProps) {
  const [roleTouched, setRoleTouched] = useState(false);
  const [cfg, setCfg] = useState<SessionConfig>({
    track: initialTrack,
    role: DEFAULT_ROLE_FOR_TRACK[initialTrack] || 'Software Engineer',
    companyName: '',
    difficulty: 'Realistic',
    length: 'quick',
    style: 'Balanced',
    mode: 'PANEL',
    context: '',
  });

  const update = <K extends keyof SessionConfig>(k: K, v: SessionConfig[K]) =>
    setCfg((prev) => ({ ...prev, [k]: v }));

  const selectTrack = (trackId: string) => {
    setCfg((prev) => ({
      ...prev,
      track: trackId,
      role: roleTouched ? prev.role : DEFAULT_ROLE_FOR_TRACK[trackId] || prev.role,
    }));
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-10">
      <button
        type="button"
        onClick={onBack}
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-400 hover:text-white sm:mb-6"
      >
        <ArrowLeft className="h-4 w-4" />
        Back
      </button>

      <div className="animate-enter">
        <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-signal">Session Configuration</div>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">Configure your interview room</h1>
        <p className="mt-2 text-sm text-slate-400">
          Tailor your track, target role, and interviewer style for a realistic practice loop.
        </p>

        {/* Track grid */}
        <div className="mt-8">
          <label className="mb-3 block font-mono text-[11px] uppercase tracking-[0.14em] text-slate-400">
            1. Select Track
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {TRACKS.map((t) => {
              const selected = cfg.track === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => selectTrack(t.id)}
                  className={`rounded-xl border p-4 text-left transition-all ${
                    selected
                      ? 'border-signal bg-signal/[0.08] text-white'
                      : 'border-white/[0.08] bg-surface/80 text-slate-300 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold">{t.title}</span>
                    <span className="font-mono text-[9px] uppercase tracking-wider" style={{ color: t.accent }}>
                      {t.badge}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">{t.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Role & Context */}
        <div className="glass-panel mt-6 grid gap-4 rounded-2xl p-4 sm:grid-cols-2 sm:gap-5 sm:p-6">
          <div>
            <label htmlFor="vk-role" className="mb-2 block font-mono text-[11px] uppercase tracking-[0.14em] text-slate-400">
              Target Role
            </label>
            <input
              id="vk-role"
              list="vk-roles"
              value={cfg.role}
              onChange={(e) => {
                setRoleTouched(true);
                update('role', e.target.value);
              }}
              className="w-full rounded-xl border border-white/[0.12] bg-obsidian/80 px-3.5 py-2.5 text-sm text-white outline-none focus:border-signal"
              placeholder="Software Engineer"
            />
            <datalist id="vk-roles">
              {ROLES.map((r) => (
                <option key={r} value={r} />
              ))}
            </datalist>
          </div>

          <div>
            <label htmlFor="vk-company" className="mb-2 block font-mono text-[11px] uppercase tracking-[0.14em] text-slate-400">
              Company / Investor (Optional)
            </label>
            <input
              id="vk-company"
              value={cfg.companyName}
              onChange={(e) => update('companyName', e.target.value)}
              className="w-full rounded-xl border border-white/[0.12] bg-obsidian/80 px-3.5 py-2.5 text-sm text-white outline-none focus:border-signal"
              placeholder="e.g. NVIDIA, Stripe, Sequoia"
            />
          </div>

          <div>
            <label className="mb-2 block font-mono text-[11px] uppercase tracking-[0.14em] text-slate-400">
              Interview Mode
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(['SINGLE', 'PANEL'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => update('mode', m)}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                    cfg.mode === m
                      ? 'border-signal bg-signal/[0.1] text-white'
                      : 'border-white/[0.1] bg-obsidian/60 text-slate-400 hover:text-white'
                  }`}
                >
                  {m === 'PANEL' ? <Users className="h-3.5 w-3.5" /> : <Mic2 className="h-3.5 w-3.5" />}
                  {m === 'PANEL' ? 'Panel (3 AI)' : 'Single'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-2 block font-mono text-[11px] uppercase tracking-[0.14em] text-slate-400">
              Session Length
            </label>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'quick' as const, label: 'Quick (3 Qs)' },
                { id: 'standard' as const, label: 'Full (5 Qs)' },
              ].map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => update('length', l.id)}
                  className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                    cfg.length === l.id
                      ? 'border-signal bg-signal/[0.1] text-white'
                      : 'border-white/[0.1] bg-obsidian/60 text-slate-400 hover:text-white'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="mb-2 block font-mono text-[11px] uppercase tracking-[0.14em] text-slate-400">
              Interviewer Style
            </label>
            <div className="grid grid-cols-3 gap-2">
              {['Supportive', 'Balanced', 'Challenging'].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => update('style', s)}
                  className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                    cfg.style === s
                      ? 'border-indigoPulse bg-indigoPulse/15 text-white'
                      : 'border-white/[0.1] bg-obsidian/60 text-slate-400 hover:text-white'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="vk-context" className="mb-2 block font-mono text-[11px] uppercase tracking-[0.14em] text-slate-400">
              Scenario / Job Context (Optional)
            </label>
            <textarea
              id="vk-context"
              rows={2}
              value={cfg.context}
              onChange={(e) => update('context', e.target.value)}
              className="w-full resize-none rounded-xl border border-white/[0.12] bg-obsidian/80 px-3.5 py-2.5 text-sm text-white outline-none focus:border-signal"
              placeholder="Paste role focus, deal objection, pitch thesis, or oral board prompt..."
            />
          </div>
        </div>

        {/* Panel preview */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-surface/60 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex -space-x-2">
              {(cfg.mode === 'PANEL' ? INTERVIEWERS : [INTERVIEWERS[0]]).map((p) => (
                <img
                  key={p.id}
                  src={p.avatar}
                  alt={p.name}
                  className="h-9 w-9 rounded-full border-2 border-obsidian object-cover object-top"
                />
              ))}
            </div>
            <div className="text-xs text-slate-300">
              <strong className="text-white">{cfg.mode === 'PANEL' ? 'Full panel ready' : '1-on-1 interviewer ready'}</strong>
              <span className="block text-slate-400">Voice TTS + live SpeechRecognition + text fallback</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onStart(cfg)}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-signal px-6 py-3 text-sm font-bold text-obsidian transition-transform hover:scale-[1.02] active:scale-[0.98] sm:w-auto"
          >
            Enter Interview Room
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
