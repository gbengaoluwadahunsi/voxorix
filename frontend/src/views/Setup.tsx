import { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Loader2, Mic2, Upload, Users } from 'lucide-react';
import { extractContextFile } from '../lib/api';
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
  sales_enablement: 'Enterprise Account Executive',
  pitch: 'Founder / Pitch',
};

export function Setup({ initialTrack = 'sales_enablement', onBack, onStart }: SetupProps) {
  const [roleTouched, setRoleTouched] = useState(false);
  const [uploadNote, setUploadNote] = useState('');
  const [isLaunching, setIsLaunching] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [cfg, setCfg] = useState<SessionConfig>({
    track: initialTrack,
    role: DEFAULT_ROLE_FOR_TRACK[initialTrack] || 'Enterprise Account Executive',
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

  const handleContextFile = async (file?: File) => {
    if (!file) return;
    setUploadNote('Reading file...');
    const lower = file.name.toLowerCase();
    const isBinaryDoc = lower.endsWith('.pdf') || lower.endsWith('.docx');
    try {
      if (isBinaryDoc) {
        const extracted = await extractContextFile(file);
        if (!extracted.ok || !extracted.text) {
          setUploadNote(extracted.error || 'Could not read that file. Paste the key text below.');
          return;
        }
        update('context', extracted.text);
        const words = extracted.text.trim().split(/\s+/).length;
        setUploadNote(
          `Loaded ${file.name} (${words} words${extracted.truncated ? ', trimmed to 6,000 characters' : ''})`
        );
        return;
      }
      const text = (await file.text()).slice(0, 6000);
      if (!text.trim()) {
        setUploadNote('That file is empty — paste the key text below.');
        return;
      }
      update('context', text);
      setUploadNote(`Loaded ${file.name} (${text.trim().split(/\s+/).length} words)`);
    } catch {
      setUploadNote('Could not read file — please paste the text below.');
    }
  };

  const activeTrack = TRACKS.find((t) => t.id === cfg.track) || TRACKS[0];

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-12">
      <button
        type="button"
        onClick={onBack}
        className="mb-6 inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 transition-colors hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to overview
      </button>

      <div className="border-b border-white/[0.09] pb-7">
        <h1 className="text-3xl font-extrabold tracking-[-0.03em] text-white sm:text-5xl">
          Set up your{' '}
          <span className="font-serif font-normal italic text-signal">room.</span>
        </h1>
        <p className="mt-2.5 max-w-xl text-sm text-slate-400">
          Pick a scenario on the left, tune the panel format and context on the right, then step in.
        </p>
      </div>

      <div className="mt-8 grid gap-10 lg:grid-cols-[1.05fr_1fr] lg:gap-14">
        {/* Left: Numbered hairline track selector */}
        <div>
          <div className="mb-3 font-mono text-[11px] uppercase tracking-[0.14em] text-slate-400">
            01 · Scenario
          </div>
          <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
            {TRACKS.map((t, idx) => {
              const selected = cfg.track === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => selectTrack(t.id)}
                  className={`group flex w-full items-start gap-4 border-l-2 px-3 py-4 text-left transition-colors sm:px-4 ${
                    selected
                      ? 'border-l-signal bg-surface'
                      : 'border-l-transparent hover:bg-surface/60'
                  }`}
                >
                  <span className="tabular-nums mt-0.5 font-mono text-[11px] text-slate-500">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className={`text-sm font-bold sm:text-[15px] ${selected ? 'text-white' : 'text-slate-300 group-hover:text-white'}`}>
                        {t.title}
                      </span>
                      <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate-500">
                        {t.category}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-400">{t.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Clean room sheet */}
        <div className="flex flex-col justify-between gap-8">
          <div className="space-y-6">
            <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate-400">
              02 · Parameters
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="vk-role" className="mb-1.5 block text-xs font-semibold text-white">
                  Target role
                </label>
                <input
                  id="vk-role"
                  list="vk-roles"
                  value={cfg.role}
                  onChange={(e) => {
                    setRoleTouched(true);
                    update('role', e.target.value);
                  }}
                  className="w-full rounded-lg border border-white/[0.14] bg-surface px-3.5 py-2.5 text-sm text-white outline-none transition-colors focus:border-signal"
                  placeholder="Software Engineer"
                />
                <datalist id="vk-roles">
                  {ROLES.map((r) => (
                    <option key={r} value={r} />
                  ))}
                </datalist>
              </div>

              <div>
                <label htmlFor="vk-company" className="mb-1.5 block text-xs font-semibold text-white">
                  Company or investor <span className="font-normal text-slate-500">(optional)</span>
                </label>
                <input
                  id="vk-company"
                  value={cfg.companyName}
                  onChange={(e) => update('companyName', e.target.value)}
                  className="w-full rounded-lg border border-white/[0.14] bg-surface px-3.5 py-2.5 text-sm text-white outline-none transition-colors focus:border-signal"
                  placeholder="e.g. Stripe, Sequoia"
                />
              </div>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <span className="mb-1.5 block text-xs font-semibold text-white">Room format</span>
                <div className="grid grid-cols-2 gap-2">
                  {(['SINGLE', 'PANEL'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => update('mode', m)}
                      className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors ${
                        cfg.mode === m
                          ? 'border-ink bg-ink text-obsidian'
                          : 'border-white/[0.14] bg-surface text-slate-400 hover:text-white'
                      }`}
                    >
                      {m === 'PANEL' ? <Users className="h-3.5 w-3.5" /> : <Mic2 className="h-3.5 w-3.5" />}
                      {m === 'PANEL' ? 'Panel (3)' : '1-on-1'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-semibold text-white">Length</span>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'quick' as const, label: '3 Questions' },
                    { id: 'standard' as const, label: '5 Questions' },
                  ].map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => update('length', l.id)}
                      className={`rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors ${
                        cfg.length === l.id
                          ? 'border-ink bg-ink text-obsidian'
                          : 'border-white/[0.14] bg-surface text-slate-400 hover:text-white'
                      }`}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-semibold text-white">Questioning style</span>
              <div className="grid grid-cols-3 gap-2">
                {['Supportive', 'Balanced', 'Challenging'].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => update('style', s)}
                    className={`rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors ${
                      cfg.style === s
                        ? 'border-ink bg-ink text-obsidian'
                        : 'border-white/[0.14] bg-surface text-slate-400 hover:text-white'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="vk-context" className="text-xs font-semibold text-white">
                  Briefing context <span className="font-normal text-slate-500">(optional)</span>
                </label>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 text-[11px] font-medium text-signal hover:underline"
                >
                  <Upload className="h-3 w-3" />
                  Upload resume / JD / notes
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".txt,.md,.csv,.json,.pdf,.docx"
                  className="hidden"
                  onChange={(e) => void handleContextFile(e.target.files?.[0])}
                />
              </div>
              <textarea
                id="vk-context"
                rows={3}
                value={cfg.context}
                onChange={(e) => update('context', e.target.value)}
                className="w-full resize-none rounded-lg border border-white/[0.14] bg-surface px-3.5 py-2.5 text-sm text-white outline-none transition-colors focus:border-signal"
                placeholder="Paste a resume, job description, pitch thesis, or sales objection playbook..."
              />
              {uploadNote && (
                <p className="mt-1.5 font-mono text-[10px] text-slate-400">{uploadNote}</p>
              )}
            </div>
          </div>

          {/* Launch footer */}
          <div className="flex flex-col gap-4 border-t border-white/[0.09] pt-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex -space-x-2">
                {(cfg.mode === 'PANEL' ? INTERVIEWERS : [INTERVIEWERS[0]]).map((p) => (
                  <img
                    key={p.id}
                    src={p.avatar}
                    alt={p.name}
                    className="h-8 w-8 rounded-full border-2 border-obsidian object-cover object-top"
                  />
                ))}
              </div>
              <div className="text-xs">
                <div className="font-bold text-white">{activeTrack.title}</div>
                <div className="text-slate-400">
                  {cfg.mode === 'PANEL' ? 'Maya, Jonas & Sophia' : '1-on-1 interviewer'} · {cfg.style}
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={isLaunching}
              onClick={async () => {
                setIsLaunching(true);
                await Promise.resolve(onStart(cfg));
                setIsLaunching(false);
              }}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-ink px-6 py-3 text-sm font-semibold text-obsidian transition-opacity hover:opacity-90 disabled:opacity-60 sm:w-auto"
            >
              {isLaunching ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {isLaunching ? 'Tailoring room...' : 'Enter Room'}
              {!isLaunching && <ArrowRight className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
