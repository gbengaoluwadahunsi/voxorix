import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Loader2, Lock, Mic, MicOff, RotateCcw, Send, Sparkles, Volume2 } from 'lucide-react';
import { evaluateRemoteAnswerStream, prefetchTtsAudio, transcribeAudioBlob } from '../lib/api';
import { analyzeDelivery, type DeliveryMetrics, type WordTiming } from '../lib/delivery';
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
  isPro: boolean;
  onUpgrade: () => void;
  onFinish: (answers: EvaluationResult[], questions: QuestionItem[]) => void;
  onExit: () => void;
}

export function Interview({ sessionId, config, questions, isPro, onUpgrade, onFinish, onExit }: InterviewProps) {
  const [roomQuestions, setRoomQuestions] = useState<QuestionItem[]>(questions);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<EvaluationResult[]>([]);
  const [transcript, setTranscript] = useState('');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [evalStatus, setEvalStatus] = useState('Evaluating...');
  const [result, setResult] = useState<EvaluationResult | null>(null);
  const [delivery, setDelivery] = useState<DeliveryMetrics | null>(null);
  const [wordTimings, setWordTimings] = useState<WordTiming[]>([]);
  const [recordedDuration, setRecordedDuration] = useState(0);
  const [questionExpanded, setQuestionExpanded] = useState(false);
  const [showModel, setShowModel] = useState(false);
  const recRef = useRef<RecognizerHandle | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordStartedAtRef = useRef<number>(0);

  const current = roomQuestions[index];
  const isFollowUpTurn = Boolean(current?.isFollowUp);
  const interviewer = getInterviewerById(current?.interviewerId);
  const challenger = INTERVIEWERS.find((p) => p.id !== interviewer.id) || INTERVIEWERS[1];
  const activePromptText = current?.text || '';

  const stopCapture = () => {
    recRef.current?.stop();
    recRef.current = null;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setIsListening(false);
  };

  useEffect(() => {
    if (!activePromptText) return;
    setQuestionExpanded(false);
    speakText(activePromptText, interviewer.id, {
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
    });

    const next = roomQuestions[index + 1];
    if (next) {
      prefetchTtsAudio(next.text, getInterviewerById(next.interviewerId).id);
    }

    return () => {
      stopSpeaking();
      stopCapture();
    };
  }, [current?.id, activePromptText]);

  const toggleMic = async () => {
    if (isListening) {
      stopCapture();
      return;
    }
    stopSpeaking();
    setIsSpeaking(false);
    setDelivery(null);
    setWordTimings([]);
    setRecordedDuration(0);
    recordStartedAtRef.current = performance.now();

    let startedAny = false;

    const rec = createRecognizer({
      onTranscript: (text) => setTranscript(text),
      onError: () => {},
      onEnd: () => {},
    });
    if (rec) {
      recRef.current = rec;
      rec.start();
      startedAny = true;
    }

    if (navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;
        audioChunksRef.current = [];
        const recorder = new MediaRecorder(stream);
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (evt) => {
          if (evt.data && evt.data.size > 0) {
            audioChunksRef.current.push(evt.data);
          }
        };

        recorder.onstop = async () => {
          const chunks = audioChunksRef.current;
          audioChunksRef.current = [];
          if (!chunks.length) return;
          const mimeType = recorder.mimeType || 'audio/webm';
          const blob = new Blob(chunks, { type: mimeType });
          if (blob.size < 1000) return;

          const elapsed = recordStartedAtRef.current > 0 ? (performance.now() - recordStartedAtRef.current) / 1000 : 0;
          setRecordedDuration(elapsed);
          setIsTranscribing(true);
          try {
            const remote = await transcribeAudioBlob(blob, 'en');
            if (remote?.text) {
              setTranscript(remote.text);
              setWordTimings(remote.words);
              setDelivery(analyzeDelivery(remote.text, remote.words, elapsed));
            }
          } finally {
            setIsTranscribing(false);
          }
        };

        recordStartedAtRef.current = performance.now();
        recorder.start();
        startedAny = true;
      } catch {
        // Mic permission denied or unavailable; rely on SpeechRecognition or text input
      }
    }

    if (!startedAny) {
      alert('Microphone recording is unavailable in this browser. Type your response directly below.');
      return;
    }
    setIsListening(true);
  };

  const submitAnswer = async () => {
    if (!current || isEvaluating) return;
    if (isListening) {
      stopCapture();
      return;
    }
    stopSpeaking();
    setIsSpeaking(false);

    const text = transcript.trim();
    if (!text) return;

    const elapsedSec = recordStartedAtRef.current > 0 ? (performance.now() - recordStartedAtRef.current) / 1000 : 0;
    const finalDelivery = analyzeDelivery(text, wordTimings, recordedDuration || elapsedSec);
    setDelivery(finalDelivery);

    setIsEvaluating(true);
    setEvalStatus('Scoring response...');
    const remote = await evaluateRemoteAnswerStream(
      {
        session_id: sessionId,
        question_id: current.id,
        question_text: activePromptText,
        transcript: text,
        role_title: config.role,
        track: config.track,
        company_name: config.companyName,
        context: config.context,
        delivery: finalDelivery,
      },
      (msg) => setEvalStatus(msg)
    );
    const finalEval = remote || { ...evaluateLocally(activePromptText, text, config.role), delivery: finalDelivery };
    finalEval.delivery = finalEval.delivery || finalDelivery;
    setResult(finalEval);
    setShowModel(false);
    setIsEvaluating(false);
  };

  const resetTurn = () => {
    setResult(null);
    setTranscript('');
    setDelivery(null);
    setWordTimings([]);
    setRecordedDuration(0);
    setShowModel(false);
    recordStartedAtRef.current = 0;
  };

  const handleAnswerFollowUp = () => {
    if (!result?.followUpQuestion || !current || isFollowUpTurn) return;
    const followUpText = result.followUpQuestion.trim();
    if (!followUpText) return;
    const nextAnswers = [...answers, result];
    setAnswers(nextAnswers);
    const maxId = roomQuestions.reduce((max, q) => Math.max(max, q.id), 0);
    const followUpQuestion: QuestionItem = {
      id: maxId + 1,
      text: followUpText,
      role: current.role,
      interviewerId: challenger.id,
      type: 'behavioral',
      isFollowUp: true,
    };
    const nextQuestions = [...roomQuestions.slice(0, index + 1), followUpQuestion, ...roomQuestions.slice(index + 1)];
    setRoomQuestions(nextQuestions);
    resetTurn();
    setIndex(index + 1);
  };

  const handleNext = () => {
    if (!result) return;
    const nextAnswers = [...answers, result];
    setAnswers(nextAnswers);
    resetTurn();

    if (index + 1 >= roomQuestions.length) {
      onFinish(nextAnswers, roomQuestions);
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

  const displayPause =
    delivery?.longestPauseSec != null
      ? `${delivery.longestPauseSec}s`
      : delivery?.durationSec
        ? `${delivery.durationSec}s`
        : '—';

  return (
    <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-8">
      <div className="mb-5 flex items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <span className="tabular-nums shrink-0 font-mono text-xs font-semibold text-white">
            {String(index + 1).padStart(2, '0')} / {String(roomQuestions.length).padStart(2, '0')}
          </span>
          <div className="h-[2px] w-full max-w-[180px] overflow-hidden bg-white/[0.1]">
            <div
              className="h-full bg-signal transition-all duration-500"
              style={{ width: `${((index + (result ? 1 : 0)) / roomQuestions.length) * 100}%` }}
            />
          </div>
          <span className="hidden truncate text-xs text-slate-400 sm:inline">{config.role}</span>
        </div>

        <button
          type="button"
          onClick={() => {
            stopSpeaking();
            stopCapture();
            onExit();
          }}
          className="text-xs font-medium text-slate-400 transition-colors hover:text-white"
        >
          Exit room
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.08fr_1fr] lg:gap-10">
        <div className="space-y-3">
          {config.mode === 'PANEL' && (
            <div className="grid grid-cols-3 border-b border-white/[0.08] pb-3">
              {INTERVIEWERS.map((p) => {
                const active = p.id === interviewer.id;
                return (
                  <div
                    key={p.id}
                    className={`flex items-center gap-2 border-b-2 pb-2 transition-opacity ${
                      active ? 'border-signal opacity-100' : 'border-transparent opacity-45'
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
                        {active ? 'Leading' : 'Standby'}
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
            providerLabel={result ? `${result.score}/100 · ${result.latencyMs}ms` : isFollowUpTurn ? 'Live follow-up' : 'Voxorix Live'}
          />
        </div>

        <div className="flex flex-col justify-between">
          <div className="border-b border-white/[0.09] pb-4">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400">
                {isFollowUpTurn ? `${interviewer.name.split(' ')[0]} follows up` : `${interviewer.name.split(' ')[0]} asks`}
              </span>
              <div className="flex items-center gap-3">
                {activePromptText.length > 110 && (
                  <button
                    type="button"
                    onClick={() => setQuestionExpanded((v) => !v)}
                    className="text-xs font-medium text-signal transition-colors hover:underline"
                  >
                    {questionExpanded ? 'Collapse' : 'Read full'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    speakText(activePromptText, interviewer.id, {
                      onStart: () => setIsSpeaking(true),
                      onEnd: () => setIsSpeaking(false),
                    })
                  }
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 transition-colors hover:text-white"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  Replay
                </button>
              </div>
            </div>
            <p
              className={`mt-2 font-serif text-[20px] leading-[1.28] text-white sm:text-[23px] ${
                !questionExpanded && (Boolean(result) || transcript.length > 0 || activePromptText.length > 140)
                  ? 'line-clamp-2'
                  : ''
              }`}
            >
              {activePromptText}
            </p>
          </div>

          {!result ? (
            <div className="flex flex-1 flex-col justify-between pt-5">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">Your response</span>
                  <button
                    type="button"
                    onClick={fillSample}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 transition-colors hover:text-signal"
                  >
                    <Sparkles className="h-3 w-3" />
                    Use sample answer
                  </button>
                </div>

                <textarea
                  value={transcript}
                  onChange={(e) => setTranscript(e.target.value)}
                  rows={7}
                  placeholder="Speak your answer or type directly here..."
                  className="mt-2.5 w-full resize-none rounded-lg border border-white/[0.14] bg-surface p-4 text-sm leading-relaxed text-white placeholder:text-slate-500 outline-none transition-colors focus:border-signal"
                />
                <div className="mt-2 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-slate-500">
                  <span>{transcript.trim() ? transcript.trim().split(/\s+/).length : 0} words</span>
                  <span>{isTranscribing ? 'Refining transcript & delivery...' : 'Aim for 45–90 words'}</span>
                </div>
              </div>

              <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
                <button
                  type="button"
                  onClick={toggleMic}
                  className={`inline-flex w-full items-center justify-center gap-2 rounded-lg border px-4 py-3 text-xs font-semibold transition-colors sm:flex-1 sm:text-sm ${
                    isListening
                      ? 'border-rose-500 bg-rose-500/15 text-rose-500'
                      : 'border-white/[0.14] bg-surface text-white hover:border-white/30'
                  }`}
                >
                  {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  {isListening ? 'Stop Recording' : 'Speak Answer'}
                </button>

                <button
                  type="button"
                  disabled={!transcript.trim() || isEvaluating || isTranscribing || isListening}
                  onClick={submitAnswer}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-ink px-5 py-3 text-xs font-semibold text-obsidian transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 sm:flex-1 sm:text-sm"
                >
                  {isEvaluating || isTranscribing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  {isTranscribing ? 'Transcribing...' : isEvaluating ? evalStatus : 'Evaluate Answer'}
                </button>
              </div>
            </div>
          ) : (
            <div className="animate-enter space-y-5 pt-5">
              <div className="flex flex-col items-center gap-4 border-b border-white/[0.08] pb-5 text-center sm:flex-row sm:text-left">
                <ScoreGauge score={result.score} size={96} label="Score" />
                <div className="min-w-0 flex-1">
                  <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-signal">
                    Scored in {result.latencyMs}ms
                  </div>
                  <h3 className="mt-1 text-base font-bold text-white">{result.coachingMessage}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">{result.feedback}</p>
                </div>
              </div>

              {isPro ? (
                <>
                  {delivery && (
                    <div className="grid grid-cols-3 divide-x divide-white/[0.08] border-y border-white/[0.08] py-3 text-center">
                      <div>
                        <div className="tabular-nums font-serif text-2xl leading-none text-white">
                          {delivery.wpm ?? '—'}
                        </div>
                        <div className="mt-1 font-mono text-[9px] uppercase tracking-[0.12em] text-slate-400">
                          Pace{delivery.pace ? ` · ${delivery.pace}` : ' (WPM)'}
                        </div>
                      </div>
                      <div>
                        <div className="tabular-nums font-serif text-2xl leading-none text-white">
                          {delivery.fillerCount}
                        </div>
                        <div className="mt-1 font-mono text-[9px] uppercase tracking-[0.12em] text-slate-400">
                          Fillers
                        </div>
                      </div>
                      <div>
                        <div className="tabular-nums font-serif text-2xl leading-none text-white">
                          {displayPause}
                        </div>
                        <div className="mt-1 font-mono text-[9px] uppercase tracking-[0.12em] text-slate-400">
                          {delivery.longestPauseSec != null ? 'Longest Pause' : 'Duration'}
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="space-y-3">
                    {Object.entries(result.dimensions).map(([k, v]) => (
                      <div key={k} className="grid grid-cols-[84px_1fr_32px] items-center gap-3 text-xs">
                        <span className="capitalize text-slate-400">{k}</span>
                        <div className="h-[3px] w-full overflow-hidden bg-white/[0.1]">
                          <div
                            className="h-full bg-signal transition-all duration-500"
                            style={{ width: `${v}%` }}
                          />
                        </div>
                        <span className="tabular-nums text-right font-mono text-white">{v}</span>
                      </div>
                    ))}
                  </div>

                  {showModel && (
                    <div className="space-y-2 border-l-2 border-signal pl-4 text-xs leading-relaxed text-slate-300">
                      <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-signal">
                        Model STAR rewrite
                      </div>
                      <p>{result.improvedAnswer}</p>
                      {result.coachingBreakdown?.whyItWorks && (
                        <div className="space-y-1 pt-2 text-[11px] text-slate-400">
                          <div><strong className="text-white">Include:</strong> {result.coachingBreakdown.whatToInclude}</div>
                          <div><strong className="text-white">Structure:</strong> {result.coachingBreakdown.howToStructure}</div>
                          <div><strong className="text-white">Why it works:</strong> {result.coachingBreakdown.whyItWorks}</div>
                        </div>
                      )}
                    </div>
                  )}

                  {result.followUpQuestion && (
                    <div className="flex flex-col gap-3 border-t border-white/[0.08] pt-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="text-xs leading-relaxed text-slate-300">
                        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate-400">
                          {isFollowUpTurn
                            ? `${interviewer.name.split(' ')[0]} follow-up: `
                            : config.mode === 'PANEL'
                              ? `${challenger.name.split(' ')[0]} chimes in: `
                              : 'Follow-up: '}
                        </span>
                        {result.followUpQuestion}
                      </div>
                      {!isFollowUpTurn && (
                        <button
                          type="button"
                          onClick={handleAnswerFollowUp}
                          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-signal/50 px-3 py-1.5 text-[11px] font-semibold text-signal transition-colors hover:bg-signal/10"
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                          Answer live
                        </button>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <div className="flex flex-col gap-3 rounded-xl border border-white/[0.1] bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-signal">
                      <Lock className="h-3 w-3" />
                      Pro Rubric &amp; Delivery Locked
                    </div>
                    <p className="mt-1 text-xs text-slate-400">
                      Upgrade to unlock the 5-axis STAR breakdown, STAR rewrites, WPM/filler metrics, and live panel follow-ups.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onUpgrade}
                    className="inline-flex shrink-0 items-center justify-center rounded-lg bg-signal px-3.5 py-2 text-xs font-bold text-obsidian hover:opacity-90"
                  >
                    Upgrade to Pro
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5 sm:flex">
                {isPro && (
                  <button
                    type="button"
                    onClick={() => setShowModel((s) => !s)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.14] px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-surface"
                  >
                    {showModel ? 'Hide STAR' : 'STAR Rewrite'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setResult(null)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.14] px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-surface"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Retry
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg bg-ink px-5 py-2.5 text-xs font-semibold text-obsidian hover:opacity-90 sm:ml-auto"
                >
                  {index + 1 >= roomQuestions.length ? 'View Report' : 'Next Question'}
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
