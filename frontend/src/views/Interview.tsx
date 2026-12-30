import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Loader2, Mic, MicOff, RotateCcw, Send, Sparkles, Volume2 } from 'lucide-react';
import { evaluateRemoteAnswer } from '../lib/api';
import { getInterviewerById, INTERVIEWERS, type EvaluationResult, type QuestionItem } from '../lib/models';
import { evaluateLocally } from '../lib/scoring';
import { createRecognizer, speakText, stopSpeaking, type RecognizerHandle } from '../lib/speech';
import { ScoreGauge } from '../components/ScoreGauge';
import { StageAvatar } from '../components/StageAvatar';
import type { SessionConfig } from './Setup';

interface InterviewProps {
  sessionId: string;
  config: SessionConfig;
  questions: QuestionItem[];
  onFinish: (answers: EvaluationResult[]) => void;
  onExit: () => void;
}

export function Interview({ sessionId, config, questions, onFinish, onExit }: InterviewProps) {
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<EvaluationResult[]>([]);
  const [transcript, setTranscript] = useState('');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [result, setResult] = useState<EvaluationResult | null>(null);
  const [showModel, setShowModel] = useState(false);
  const recRef = useRef<RecognizerHandle | null>(null);

  const current = questions[index];
  const interviewer = getInterviewerById(current?.interviewerId);
  const challenger = INTERVIEWERS.find((p) => p.id !== interviewer.id) || INTERVIEWERS[1];

  useEffect(() => {
    if (!current) return;
    speakText(current.text, interviewer.id, {
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
    });
    return () => {
      stopSpeaking();
      recRef.current?.stop();
    };
  }, [current?.id]);

  const toggleMic = () => {
    if (isListening) {
      recRef.current?.stop();
      setIsListening(false);
      return;
    }
    stopSpeaking();
    setIsSpeaking(false);
    const rec = createRecognizer({
      onTranscript: (text) => setTranscript(text),
      onError: () => setIsListening(false),
      onEnd: () => setIsListening(false),
    });
    if (!rec) {
      alert('Speech recognition is unavailable in this browser. Type your response directly below.');
      return;
    }
    recRef.current = rec;
    setIsListening(true);
    rec.start();
  };

  const submitAnswer = async () => {
    if (!current || isEvaluating) return;
    recRef.current?.stop();
    setIsListening(false);
    stopSpeaking();
    setIsSpeaking(false);

    const text = transcript.trim();
    if (!text) return;

    setIsEvaluating(true);
    const remote = await evaluateRemoteAnswer({
      session_id: sessionId,
      question_id: current.id,
      question_text: current.text,
      transcript: text,
      role_title: config.role,
      track: config.track,
      company_name: config.companyName,
    });
    const finalEval = remote || evaluateLocally(current.text, text, config.role);
    setResult(finalEval);
    setShowModel(false);
    setIsEvaluating(false);
  };

  const handleNext = () => {
    if (!result) return;
    const nextAnswers = [...answers];
    nextAnswers[index] = result;
    setAnswers(nextAnswers);
    setResult(null);
    setTranscript('');
    setShowModel(false);

    if (index + 1 >= questions.length) {
      onFinish(nextAnswers);
    } else {
      setIndex((i) => i + 1);
    }
  };

  const fillSample = () => {
    setTranscript(
      'In my previous team, we faced a severe p95 latency spike hitting enterprise customers during peak traffic. ' +
        'First, I profiled the inference pipeline and identified unbatched GPU calls as the primary bottleneck. ' +
        'I decided to implement dynamic micro-batching and structured response caching with clear rollback guardrails. ' +
        'As a result, we reduced p95 latency by 42%, cut compute cost by 28%, and improved SLA reliability.'
    );
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-8">
      {/* Header bar */}
      <div className="mb-4 flex items-center justify-between gap-3 sm:mb-6">
        <div className="min-w-0 flex-1">
          <div className="truncate font-mono text-[10px] uppercase tracking-[0.12em] text-signal sm:text-[11px] sm:tracking-[0.14em]">
            Q{index + 1}/{questions.length} · {config.role}
          </div>
          <div className="mt-2 h-1.5 w-full max-w-[240px] overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className="h-full rounded-full bg-signal transition-all duration-500"
              style={{ width: `${((index + (result ? 1 : 0)) / questions.length) * 100}%` }}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            stopSpeaking();
            recRef.current?.stop();
            onExit();
          }}
          className="rounded-lg border border-white/[0.1] px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-white/[0.05]"
        >
          Exit Room
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.05fr_1fr]">
        {/* Left: Panel Strip (if Panel Mode) + Stage Avatar + Active Question */}
        <div className="space-y-4">
          {config.mode === 'PANEL' && (
            <div className="glass-panel grid grid-cols-3 gap-1.5 rounded-2xl p-2 sm:gap-2 sm:p-2.5">
              {INTERVIEWERS.map((p) => {
                const active = p.id === interviewer.id;
                return (
                  <div
                    key={p.id}
                    className={`flex flex-col items-center gap-1 rounded-xl px-1.5 py-2 text-center transition-all sm:flex-row sm:gap-2.5 sm:px-2.5 sm:text-left ${
                      active ? 'bg-signal/12 ring-1 ring-signal/50' : 'opacity-60'
                    }`}
                  >
                    <img
                      src={p.avatar}
                      alt={p.name}
                      className="h-8 w-8 shrink-0 rounded-full object-cover object-top"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-[11px] font-bold text-white sm:text-xs">{p.name.split(' ')[0]}</div>
                      <div className="truncate font-mono text-[8px] uppercase tracking-wider text-slate-400 sm:text-[9px]">
                        {active ? 'Leading' : 'Listening'}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <StageAvatar
            interviewer={interviewer}
            isSpeaking={isSpeaking}
            isListening={isListening}
            providerLabel={result ? `${result.score}/100 · ${result.latencyMs}ms` : 'Voxorix Studio'}
          />

          <div className="glass-panel rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400">
                Active Prompt
              </span>
              <button
                type="button"
                onClick={() =>
                  speakText(current.text, interviewer.id, {
                    onStart: () => setIsSpeaking(true),
                    onEnd: () => setIsSpeaking(false),
                  })
                }
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-signal hover:bg-signal/10"
              >
                <Volume2 className="h-3.5 w-3.5" />
                Replay
              </button>
            </div>
            <p className="mt-2 text-base font-semibold leading-relaxed text-white sm:text-lg">
              {current?.text}
            </p>
          </div>
        </div>

        {/* Right: Answer Input OR Evaluation Result */}
        <div className="glass-panel flex flex-col justify-between rounded-2xl p-4 sm:p-6">
          {!result ? (
            <>
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate-400">
                    Your Response
                  </span>
                  <button
                    type="button"
                    onClick={fillSample}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-mono text-[10px] text-indigoPulse hover:bg-indigoPulse/10"
                  >
                    <Sparkles className="h-3 w-3" />
                    Insert sample answer
                  </button>
                </div>

                <textarea
                  value={transcript}
                  onChange={(e) => setTranscript(e.target.value)}
                  rows={8}
                  placeholder="Press the mic button to speak your answer, or type your response here using STAR structure..."
                  className="mt-3 w-full resize-none rounded-xl border border-white/[0.12] bg-obsidian/80 p-4 text-sm leading-relaxed text-white placeholder:text-slate-500 outline-none focus:border-signal"
                />
                <div className="mt-2 flex items-center justify-between font-mono text-[11px] text-slate-500">
                  <span>{transcript.trim() ? transcript.trim().split(/\s+/).length : 0} words</span>
                  <span>Target: 45–90 words with concrete metrics</span>
                </div>
              </div>

              <div className="mt-5 flex flex-col gap-2.5 sm:mt-6 sm:flex-row sm:items-center sm:gap-3">
                <button
                  type="button"
                  onClick={toggleMic}
                  className={`inline-flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition-colors sm:flex-1 ${
                    isListening
                      ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                      : 'border-white/[0.12] bg-elevated text-white hover:border-signal/50'
                  }`}
                >
                  {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4 text-signal" />}
                  {isListening ? 'Stop Recording' : 'Speak Answer'}
                </button>

                <button
                  type="button"
                  disabled={!transcript.trim() || isEvaluating}
                  onClick={submitAnswer}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-signal px-5 py-3 text-sm font-bold text-obsidian transition-transform hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-45 sm:flex-1"
                >
                  {isEvaluating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  {isEvaluating ? 'Scoring...' : 'Evaluate Answer'}
                </button>
              </div>
            </>
          ) : (
            <div className="animate-enter space-y-4 sm:space-y-5">
              <div className="flex flex-col items-center gap-3 text-center sm:flex-row sm:gap-5 sm:text-left">
                <ScoreGauge score={result.score} size={104} label="Score" />
                <div className="min-w-0 flex-1">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-signal/10 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-signal">
                    Rubric Evaluation · {result.latencyMs}ms
                  </div>
                  <h3 className="mt-2 text-base font-bold text-white">{result.coachingMessage}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">{result.feedback}</p>
                </div>
              </div>

              {/* 5-Axis Dimensions */}
              <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-obsidian/60 p-4">
                {Object.entries(result.dimensions).map(([k, v]) => (
                  <div key={k} className="grid grid-cols-[78px_1fr_32px] items-center gap-2.5 text-xs sm:grid-cols-[90px_1fr_34px] sm:gap-3">
                    <span className="capitalize text-slate-400">{k}</span>
                    <div className="h-2 overflow-hidden rounded-full bg-white/[0.08]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-indigoPulse to-signal transition-all duration-500"
                        style={{ width: `${v}%` }}
                      />
                    </div>
                    <span className="tabular-nums text-right font-mono text-slate-200">{v}</span>
                  </div>
                ))}
              </div>

              {showModel && (
                <div className="space-y-2.5 rounded-xl border border-indigoPulse/30 bg-indigoPulse/[0.08] p-4 text-xs leading-relaxed text-slate-200">
                  <div>
                    <div className="mb-1 font-mono text-[10px] uppercase tracking-wider text-indigoPulse">
                      Executive STAR Model Answer
                    </div>
                    <p>{result.improvedAnswer}</p>
                  </div>
                  {result.coachingBreakdown?.whyItWorks && (
                    <div className="border-t border-indigoPulse/20 pt-2.5 text-[11px] text-slate-300">
                      <div>
                        <strong className="text-white">Include: </strong>
                        {result.coachingBreakdown.whatToInclude}
                      </div>
                      <div className="mt-1">
                        <strong className="text-white">Structure: </strong>
                        {result.coachingBreakdown.howToStructure}
                      </div>
                      <div className="mt-1">
                        <strong className="text-white">Why it works: </strong>
                        {result.coachingBreakdown.whyItWorks}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="rounded-xl border border-white/[0.08] bg-surface/80 p-3.5 text-xs text-slate-300">
                <span className="font-mono text-[10px] uppercase tracking-wider text-signal">
                  {config.mode === 'PANEL' ? `${challenger.name.split(' ')[0]} chimes in: ` : 'Follow-up Probe: '}
                </span>
                {result.followUpQuestion}
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap">
                <button
                  type="button"
                  onClick={() => setShowModel((s) => !s)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] px-3 py-2.5 text-xs font-semibold text-slate-200 hover:bg-white/[0.05] sm:px-4"
                >
                  <Sparkles className="h-3.5 w-3.5 text-indigoPulse" />
                  {showModel ? 'Hide STAR' : 'STAR Answer'}
                </button>
                <button
                  type="button"
                  onClick={() => setResult(null)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] px-3 py-2.5 text-xs font-semibold text-slate-200 hover:bg-white/[0.05] sm:px-4"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Retry
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl bg-signal px-5 py-2.5 text-xs font-bold text-obsidian hover:scale-[1.01] sm:col-span-1 sm:ml-auto"
                >
                  {index + 1 >= questions.length ? 'Finish & View Report' : 'Next Question'}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
