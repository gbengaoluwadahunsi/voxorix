import { useState } from 'react';
import { ArrowLeft, Check, Download, Lock, Printer, RotateCcw, Share2 } from 'lucide-react';
import { calibratedBandForScore, TRACKS, type QuestionItem, type SessionRecord } from '../lib/models';
import { ScoreGauge } from '../components/ScoreGauge';

interface ReportProps {
  session: SessionRecord;
  isPro: boolean;
  isSharedView?: boolean;
  onUpgrade: () => void;
  onRetryQuestion?: (question: QuestionItem, session: SessionRecord) => void;
  onBack: () => void;
}

export function Report({ session, isPro, isSharedView = false, onUpgrade, onRetryQuestion, onBack }: ReportProps) {
  const [copied, setCopied] = useState(false);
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

  const deliveries = valid
    .map((a) => a.delivery)
    .filter((d): d is NonNullable<typeof d> => Boolean(d));
  const wpmSamples = deliveries
    .map((d) => d.wpm)
    .filter((w): w is number => typeof w === 'number');
  const avgWpm = wpmSamples.length
    ? Math.round(wpmSamples.reduce((sum, w) => sum + w, 0) / wpmSamples.length)
    : null;
  const avgPace = avgWpm == null ? null : avgWpm < 110 ? 'Slow' : avgWpm > 165 ? 'Fast' : 'On pace';
  const totalFillers = deliveries.reduce((sum, d) => sum + d.fillerCount, 0);
  const pauseSamples = deliveries
    .map((d) => d.longestPauseSec)
    .filter((p): p is number => typeof p === 'number');
  const longestPause = pauseSamples.length ? Math.max(...pauseSamples) : null;

  const weakestIdx = session.questions.reduce((bestIdx, _q, idx) => {
    const score = session.answers[idx]?.score ?? 0;
    const bestScore = session.answers[bestIdx]?.score ?? 0;
    return score < bestScore ? idx : bestIdx;
  }, 0);
  const weakestQuestion = session.questions[weakestIdx];
  const weakestScore = session.answers[weakestIdx]?.score ?? 0;

  const copyShareLink = async () => {
    const url = new URL(window.location.href);
    url.pathname = '/report';
    url.search = `?share=${encodeURIComponent(session.id)}`;
    url.hash = '';
    try {
      await navigator.clipboard.writeText(url.toString());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      window.prompt('Copy this shareable report link:', url.toString());
    }
  };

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
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="no-print mb-8 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to studio
        </button>
        <div className="flex flex-wrap gap-2">
          {!isSharedView && (
            <button
              type="button"
              onClick={() => void copyShareLink()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.14] px-3.5 py-2 text-xs font-semibold text-white hover:bg-surface"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-signal" /> : <Share2 className="h-3.5 w-3.5" />}
              {copied ? 'Link copied' : 'Share link'}
            </button>
          )}
          <button
            type="button"
            onClick={exportJson}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.14] px-3.5 py-2 text-xs font-semibold text-white hover:bg-surface"
          >
            <Download className="h-3.5 w-3.5" />
            JSON
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3.5 py-2 text-xs font-semibold text-obsidian hover:opacity-90"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / PDF
          </button>
        </div>
      </div>

      {/* Editorial Executive Briefing Sheet */}
      <article className="studio-surface rounded-xl p-6 sm:p-10">
        <header className="flex flex-col justify-between gap-6 border-b border-white/[0.09] pb-8 sm:flex-row sm:items-center">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-slate-400">
              Performance Briefing · {session.date}
            </div>
            <h1 className="mt-2 font-serif text-4xl leading-tight text-white sm:text-5xl">
              {session.role}
            </h1>
            <p className="mt-2 text-xs text-slate-400">
              {TRACKS.find((t) => t.id === session.track)?.title || session.track} · {session.answered}/{session.total} questions evaluated
            </p>
          </div>
          <ScoreGauge score={session.score} size={124} label="Overall" />
        </header>

        {/* Readiness band callout */}
        <div className="flex flex-col gap-4 border-b border-white/[0.09] py-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.14em]" style={{ color: band.color }}>
              {band.percentile}
            </div>
            <div className="mt-1 text-lg font-bold text-white">{band.label}</div>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-400">{band.summary}</p>
          </div>
          {!isSharedView && weakestQuestion && onRetryQuestion && (
            <button
              type="button"
              onClick={() => onRetryQuestion(weakestQuestion, session)}
              className="no-print inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-signal/50 px-4 py-2 text-xs font-semibold text-signal transition-colors hover:bg-signal/10"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Retry Weakest ({weakestScore})
            </button>
          )}
        </div>

        {/* Hairline 5-dimension rubric strip (Pro) */}
        {isPro ? (
          <>
            <div className="grid grid-cols-2 gap-y-5 border-b border-white/[0.09] py-7 sm:grid-cols-5 sm:divide-x sm:divide-white/[0.08]">
              {dims.map(([label, val], idx) => (
                <div key={label} className={idx === 0 ? 'sm:pr-4' : 'sm:px-4'}>
                  <div className="tabular-nums font-serif text-4xl leading-none text-white">{val}</div>
                  <div className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-slate-400">
                    {label}
                  </div>
                </div>
              ))}
            </div>

            {deliveries.length > 0 && (
              <div className="grid grid-cols-3 divide-x divide-white/[0.08] border-b border-white/[0.09] py-5 text-center">
                <div className="px-2">
                  <div className="tabular-nums font-serif text-3xl leading-none text-white">
                    {avgWpm ?? '—'}
                  </div>
                  <div className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-slate-400">
                    Avg Pace{avgPace ? ` · ${avgPace}` : ' (WPM)'}
                  </div>
                </div>
                <div className="px-2">
                  <div className="tabular-nums font-serif text-3xl leading-none text-white">{totalFillers}</div>
                  <div className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-slate-400">
                    Total Fillers
                  </div>
                </div>
                <div className="px-2">
                  <div className="tabular-nums font-serif text-3xl leading-none text-white">
                    {longestPause != null ? `${longestPause}s` : '—'}
                  </div>
                  <div className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-slate-400">
                    Longest Pause
                  </div>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="flex flex-col gap-3 border-b border-white/[0.09] py-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-signal">
                <Lock className="h-3 w-3" />
                5-Axis Rubric &amp; Delivery Analytics (Pro)
              </div>
              <p className="mt-1 text-xs text-slate-400">
                Upgrade to unlock Clarity, Relevance, Structure, Evidence, Conciseness, and WPM/filler breakdowns.
              </p>
            </div>
            <button
              type="button"
              onClick={onUpgrade}
              className="no-print inline-flex shrink-0 items-center justify-center rounded-lg bg-signal px-4 py-2 text-xs font-bold text-obsidian hover:opacity-90"
            >
              Upgrade to Pro
            </button>
          </div>
        )}

        {/* Question-by-question ledger */}
        <div className="mt-8">
          <h2 className="mb-2 font-mono text-[11px] uppercase tracking-[0.14em] text-slate-400">
            Transcript &amp; Coaching Review
          </h2>
          <div className="divide-y divide-white/[0.08]">
            {session.questions.map((q, idx) => {
              const ans = session.answers[idx];
              return (
                <div key={q.id} className="py-6">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      {q.isFollowUp && (
                        <span className="mb-1.5 inline-block font-mono text-[9px] uppercase tracking-[0.14em] text-signal">
                          Live follow-up
                        </span>
                      )}
                      <h3 className="font-serif text-xl leading-snug text-white">
                        {idx + 1}. {q.text}
                      </h3>
                    </div>
                    <span className="tabular-nums shrink-0 font-serif text-2xl text-white">
                      {ans?.score ?? 0}
                    </span>
                  </div>
                  {ans && (
                    <div className="mt-3 space-y-2 text-xs leading-relaxed">
                      <p className="text-slate-400">
                        <strong className="text-white">Your response: </strong>
                        {ans.transcript}
                      </p>
                      <p className="border-l-2 border-signal pl-3 text-slate-300">
                        <strong className="text-white">Coaching note: </strong>
                        {ans.feedback}
                      </p>
                      {isPro && (
                        <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1 font-mono text-[10px] uppercase tracking-wider text-slate-500">
                          <span>Clarity {ans.dimensions.clarity}</span>
                          <span>Relevance {ans.dimensions.relevance}</span>
                          <span>Structure {ans.dimensions.structure}</span>
                          <span>Evidence {ans.dimensions.evidence}</span>
                          <span>Conciseness {ans.dimensions.conciseness}</span>
                        </div>
                      )}
                      {isPro && ans.improvedAnswer && (
                        <div className="mt-3 rounded-lg border border-signal/25 bg-signal/[0.06] p-4">
                          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-signal">
                            Model answer
                          </div>
                          <p className="mt-2 text-xs leading-relaxed text-slate-200">{ans.improvedAnswer}</p>
                          {ans.coachingBreakdown?.whatToInclude && (
                            <div className="mt-3 space-y-1 border-t border-white/[0.08] pt-3 text-[11px] leading-relaxed text-slate-400">
                              <div><strong className="text-white">Include:</strong> {ans.coachingBreakdown.whatToInclude}</div>
                              <div><strong className="text-white">Structure:</strong> {ans.coachingBreakdown.howToStructure}</div>
                              <div><strong className="text-white">Why it works:</strong> {ans.coachingBreakdown.whyItWorks}</div>
                            </div>
                          )}
                        </div>
                      )}
                      {ans.delivery && (
                        <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 font-mono text-[10px] uppercase tracking-wider text-slate-500">
                          <span>
                            Pace: {ans.delivery.wpm != null ? `${ans.delivery.wpm} WPM` : '—'}
                            {ans.delivery.pace ? ` · ${ans.delivery.pace}` : ''}
                          </span>
                          <span>
                            Fillers: {ans.delivery.fillerCount}
                            {ans.delivery.fillerBreakdown.length > 0
                              ? ` (${ans.delivery.fillerBreakdown.map((f) => `${f.word} ×${f.count}`).join(', ')})`
                              : ''}
                          </span>
                          <span>
                            Longest pause:{' '}
                            {ans.delivery.longestPauseSec != null ? `${ans.delivery.longestPauseSec}s` : '—'}
                          </span>
                          <span>
                            Pauses: {ans.delivery.pauseCount ?? '—'}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </article>
    </div>
  );
}
