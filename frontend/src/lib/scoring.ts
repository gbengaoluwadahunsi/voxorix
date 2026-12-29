import type { EvaluationResult } from './models';

const FILLER_WORDS = new Set([
  'okay', 'ok', 'yes', 'no', 'hello', 'hi', 'hey', 'thanks', 'thank', 'fine', 'good',
  'alright', 'right', 'well', 'just', 'like', 'yeah', 'um', 'uh',
]);

const SIGNALS = [
  'because', 'result', 'outcome', 'customer', 'client', 'team', 'project', 'managed',
  'handled', 'resolved', 'improved', 'example', 'situation', 'challenge', 'delivered',
  'implemented', 'led', 'worked', 'helped', 'achieved', 'reduced', 'increased',
  'experience', 'decided', 'built', 'launched', 'metric', 'revenue', 'latency', 'ownership',
];

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

export function evaluateLocally(questionText: string, transcript: string, roleTitle: string): EvaluationResult {
  const clean = (transcript || '').trim();
  const lower = clean.toLowerCase();
  const words = lower.split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !FILLER_WORDS.has(w));
  const substantive =
    words.length >= 12 &&
    (SIGNALS.some((s) => lower.includes(s)) || ['i ', 'my ', 'we ', 'our '].filter((p) => lower.includes(p)).length >= 2);

  const modelAnswer = `[Situation] In my previous ${roleTitle} work, our team faced an unexpected bottleneck ahead of a critical deadline. [Task] I owned delivery without sacrificing reliability. [Action] I isolated the top blocker, aligned stakeholders on explicit tradeoffs, and introduced measurable checkpoints. [Result] We shipped ahead of schedule and reduced repeat issues by 28%.`;

  if (!substantive) {
    return {
      transcript: clean,
      score: 0,
      dimensions: { clarity: 0, relevance: 0, structure: 0, evidence: 0, conciseness: 0 },
      feedback: 'Not enough concrete interview signal yet. Share a real scenario, the action you owned, and the measurable result.',
      improvedAnswer: modelAnswer,
      coachingBreakdown: {
        whatToInclude: 'Name the constraint, your personal decision, and the measurable outcome.',
        howToStructure: 'STAR: 1 sentence context, 2–3 sentences action, 1 sentence measurable impact.',
        whyItWorks: 'Clear ownership tied to a number is the fastest way to earn high interviewer confidence.',
      },
      coachingMessage: 'Try again with one concrete example and a measurable result.',
      followUpQuestion: `Walk me through one specific example from your ${roleTitle} work and what changed because of you.`,
      retryRequired: true,
      provider: 'browser_local_fallback',
      model: 'voxorix-star-rubric-local',
      latencyMs: 4,
    };
  }

  const wordSet = new Set(words);
  const qWords = questionText.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3);
  const overlap = qWords.filter((w) => wordSet.has(w)).length;
  const structureHits = ['situation', 'task', 'action', 'result', 'first', 'then', 'because', 'after', 'finally'].filter((w) =>
    lower.includes(w)
  ).length;
  const actionHits = ['i led', 'i built', 'i decided', 'i worked', 'i handled', 'i designed', 'i launched', 'i implemented'].filter(
    (w) => lower.includes(w)
  ).length;
  const evidenceHits = ['customer', 'client', 'team', 'project', 'resolved', 'improved', 'reduced', 'increased', 'result', 'outcome', 'latency', 'revenue'].filter(
    (w) => lower.includes(w)
  ).length;
  const hasNum = /\b\d+[%x]?\b/.test(clean);

  const clarity = clamp((Math.min(words.length, 80) / 80) * 35 + (Math.min(structureHits, 3) / 3) * 35 + (lower.includes('because') ? 30 : 12));
  const relevance = clamp((Math.min(overlap, 5) / 5) * 68 + 24);
  const structure = clamp((Math.min(structureHits, 4) / 4) * 56 + (Math.min(actionHits, 2) / 2) * 44);
  const evidence = clamp((Math.min(evidenceHits, 5) / 5) * 68 + (hasNum ? 32 : 4));
  const conciseness = words.length < 18 ? 38 : words.length <= 75 ? 90 : words.length <= 110 ? 72 : 48;
  const overall = clamp(clarity * 0.22 + relevance * 0.26 + structure * 0.22 + evidence * 0.2 + conciseness * 0.1);

  return {
    transcript: clean,
    score: overall,
    dimensions: { clarity, relevance, structure, evidence, conciseness },
    feedback: [
      structure >= 65 ? 'Strong flow from context to outcome.' : 'Organize your response around Situation, Task, Action, and Result.',
      evidence >= 65 ? 'Good concrete evidence signals.' : 'Add a specific metric, timeframe, or business delta.',
    ].join(' '),
    improvedAnswer: modelAnswer,
    coachingBreakdown: {
      whatToInclude: 'State the constraint, your specific decision, and the measurable delta.',
      howToStructure: '15% Situation/Task, 55% Action ("I decided..."), 30% Result with concrete numbers.',
      whyItWorks: 'Clear causal ownership lets interviewers map your judgment directly to future impact.',
    },
    coachingMessage:
      overall >= 80
        ? 'Executive-ready response. High signal density and measurable outcome.'
        : overall >= 60
          ? 'Solid answer. Sharpening one metric pushes this to top-decile.'
          : 'Good start. Make your personal decision explicit and quantify the result.',
    followUpQuestion:
      overall >= 65
        ? 'What tradeoff did you reject to get that result, and how would you adapt at 10x scale?'
        : 'What exact metric or feedback proved your approach worked?',
    retryRequired: false,
    provider: 'browser_local_fallback',
    model: 'voxorix-star-rubric-local',
    latencyMs: 6,
  };
}
