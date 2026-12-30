import { ArrowLeft, Download, Printer } from 'lucide-react';
import { calibratedBandForScore, TRACKS, type SessionRecord } from '../lib/models';
import { ScoreGauge } from '../components/ScoreGauge';

interface ReportProps {
  session: SessionRecord;
  onBack: () => void;
}

export function Report({ session, onBack }: ReportProps) {
  const band = calibratedBandForScore(session.score);
  const valid = session.answers.filter((a) => a && a.score > 0);
  const avgDim = (key: keyof SessionRecord['answers'][number]['dimensions']) => {
    if (!valid.length) return 0;
    return Math.round(valid.reduce((sum, a) => sum + (a.dimensions[key] || 0), 0) / valid.length);
  };

  const dims = [
    ['Clarity', avgDim('clarity')],
    ['Relevance', avgDim('relevance')],
    ['Structure', avgDim('structure')],
    ['Evidence', avgDim('evidence')],
    ['Conciseness', avgDim('conciseness')],
  ] as const;

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(session, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `voxorix-report-${session.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-10">
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Studio
        </button>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={exportJson}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/[0.05]"
          >
            <Download className="h-3.5 w-3.5" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-signal px-3.5 py-2 text-xs font-bold text-obsidian"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / PDF
          </button>
        </div>
      </div>

      <div className="glass-panel rounded-3xl p-5 sm:p-8">
        <div className="flex flex-col items-start justify-between gap-5 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-center sm:gap-6 sm:pb-8">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-signal">
              Voxorix Performance Report
            </div>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">{session.role}</h1>
            <p className="mt-1 text-xs text-slate-400 sm:text-sm">
              {TRACKS.find((t) => t.id === session.track)?.title || session.track} · {session.date} · {session.answered}/{session.total} answered
            </p>
          </div>
          <ScoreGauge score={session.score} size={120} label="Overall" />
        </div>

        <div
          className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-4"
          style={{ borderColor: `${band.color}40`, backgroundColor: `${band.color}0D` }}
        >
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.14em]" style={{ color: band.color }}>
              Calibrated Readiness Band · {band.percentile}
            </div>
            <div className="mt-1 text-base font-bold text-white">{band.label}</div>
            <p className="mt-0.5 text-xs text-slate-400">{band.summary}</p>
          </div>
        </div>

        <div className="mt-8">
          <h2 className="mb-4 font-mono text-[11px] uppercase tracking-[0.14em] text-slate-400">
            5-Dimension Rubric Breakdown
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {dims.map(([label, val]) => (
              <div key={label} className="rounded-xl border border-white/[0.08] bg-obsidian/70 p-4 text-center">
                <div className="tabular-nums text-2xl font-extrabold text-white">{val}</div>
                <div className="mt-1 font-mono text-[10px] uppercase tracking-wider text-slate-400">{label}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-10 space-y-4">
          <h2 className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate-400">
            Question-by-Question Review
          </h2>
          {session.questions.map((q, idx) => {
            const ans = session.answers[idx];
            return (
              <div key={q.id} className="rounded-2xl border border-white/[0.08] bg-obsidian/60 p-5">
                <div className="flex items-start justify-between gap-4">
                  <h3 className="text-sm font-bold text-white">
                    Q{idx + 1}. {q.text}
                  </h3>
                  <span className="tabular-nums shrink-0 rounded-md bg-signal/10 px-2.5 py-1 font-mono text-xs font-bold text-signal">
                    {ans?.score ?? 0}/100
                  </span>
                </div>
                {ans && (
                  <>
                    <p className="mt-3 text-xs leading-relaxed text-slate-400">
                      <strong className="text-slate-200">Transcript: </strong>
                      {ans.transcript}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-emerald-300/90">
                      <strong>Coach: </strong>
                      {ans.feedback}
                    </p>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
