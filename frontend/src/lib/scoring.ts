import type { EvaluationResult } from './models';

const FILLER_WORDS = new Set([
  'okay', 'ok', 'yes', 'no', 'hello', 'hi', 'hey', 'thanks', 'thank', 'fine', 'good',
  'alright', 'right', 'well', 'just', 'like', 'yeah', 'um', 'uh',
]);

const STOP_WORDS = new Set([
  'about', 'after', 'again', 'against', 'also', 'and', 'any', 'are', 'because', 'been',
  'before', 'being', 'both', 'but', 'can', 'could', 'did', 'does', 'doing', 'done', 'each',
  'for', 'from', 'get', 'give', 'had', 'has', 'have', 'her', 'here', 'him', 'his', 'how',
  'into', 'its', 'just', 'like', 'make', 'many', 'more', 'most', 'much', 'must', 'not',
  'now', 'off', 'one', 'only', 'our', 'out', 'over', 'own', 'please', 'really', 'role',
  'same', 'say', 'she', 'should', 'some', 'such', 'take', 'tell', 'than', 'that', 'the',
  'their', 'them', 'then', 'there', 'these', 'they', 'thing', 'things', 'this', 'those',
  'through', 'time', 'too', 'under', 'very', 'want', 'was', 'way', 'we', 'well', 'were',
  'what', 'when', 'where', 'which', 'while', 'who', 'why', 'will', 'with', 'would', 'you',
  'your', 'describe', 'walk', 'question', 'answer', 'interview', 'briefly', 'example',
  'specific', 'actually', 'kind', 'sort', 'using', 'used',
]);

const TOPIC_GROUPS: string[][] = [
  ['objection', 'pushback', 'budget', 'spend', 'funding', 'afford', 'cost', 'price', 'pricing',
    'discount', 'discounting', 'procurement', 'security', 'compliance', 'legal', 'risk', 'stalled',
    'stall', 'champion', 'dark', 'reopen', 'momentum', 'deal', 'deals', 'pipeline', 'prospect',
    'buyer', 'customer', 'client', 'quota', 'revenue', 'sales', 'negotiate', 'enterprise', 'contract'],
  ['pitch', 'investor', 'investors', 'fundraising', 'raise', 'market', 'moat', 'defensible', 'copy',
    'copying', 'incumbent', 'incumbents', 'competitor', 'barrier', 'advantage', 'unit', 'economics',
    'margin', 'gross', 'cac', 'payback', 'ltv', 'arr', 'mrr', 'traction', 'pilot', 'partners',
    'design', 'repeatable', 'annual', 'contracts', 'growth', 'gtm', 'founder', 'seed', 'series'],
  ['team', 'manager', 'stakeholder', 'stakeholders', 'conflict', 'disagreement', 'failure', 'failed',
    'mistake', 'missed', 'deadline', 'tradeoff', 'tradeoffs', 'project', 'led', 'managed', 'delivered',
    'outcome', 'impact', 'challenge', 'problem', 'solution'],
];

const OWNERSHIP_RE = /\b(?:i|my team and i)\s+(?:personally\s+)?(?:led|built|decided|owned|designed|launched|implemented|created|drove|introduced|negotiated|proposed|chose|moved|rebuilt|ran|managed|secured|closed|handled|resolved|diagnosed|aligned|prioritized|persuaded|convinced|established|reduced|increased|cut|grew|saved|improved|delivered|shipped|fixed|escalated|partnered|took|set|defined|started|asked|pushed|recommended|reorganized|automated|simplified|identified|analyzed|interviewed|mapped|tested|validated|found|noticed|learned|reviewed|re-?engaged|re-?opened|converted|expanded|won|generated|earned|produced)\b/gi;
const STRONG_METRIC_RE = /(?:\$\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:k|m|b|million|billion))?|\b\d[\d,]*(?:\.\d+)?\s?(?:%|(?:percent|bps|x|ms|sec(?:ond)?s?|min(?:ute)?s?|hours?|days?|weeks?|months?|quarters?|years?)\b)|\b\d[\d,]*(?:\.\d+)?\s+(?:[a-z-]+\s+){0,2}(?:users?|customers?|accounts?|deals?|leads?|calls?|meetings?|reps?|seats?|teams?|people|engineers?|managers?)\b|\b(?:doubled|tripled|halved|cut in half|\d+(?:\.\d+)?x)\b)/gi;
const PLAIN_NUMBER_RE = /\b\d[\d,]*(?:\.\d+)?\b/g;
const TIMEFRAME_RE = /\b(?:within|over|after|by|in)\s+(?:the\s+)?(?:\d+\s+)?(?:weeks?|months?|quarters?|years?|days?|hours?|q[1-4]|one|two|three|four|five|six)\b|\b(?:weekly|monthly|quarterly|annually|per\s+(?:week|month|quarter|year)|same quarter|next quarter|last quarter)\b/i;
const VAGUE_RE = /\b(?:stuff|things|various|several|a lot|some things|whatever|etc|and so on)\b/gi;
const FILLER_RE = /\b(?:um+|uh+|er+|ah+|like|you know|basically|literally|actually|sort of|kind of|i mean)\b/gi;
const CONTEXT_RE = /\b(?:when|while|during|in my (?:previous|last|current) (?:role|job|team)|our team|we faced|we had|the challenge|the problem|at the time|at my last|today|currently|in my last role|in my previous role|we help|our pilot|most customers)\b/gi;
const TASK_RE = /\b(?:needed to|had to|responsible for|my goal|target was|asked to|tasked with|my job was|objective was|my role was|lacked|struggled|at risk)\b/gi;
const RESULT_RE = /\b(?:as a result|resulted in|which led to|which meant|outcome|impact was|reached|drove|generated|earned|produced|won|converted|expanded|resulting in|we (?:reduced|increased|grew|saved|closed|improved|delivered|shipped|achieved|cut|reached)|i (?:reduced|increased|grew|saved|closed|improved|delivered|shipped|achieved|cut))\b/gi;
const RESULT_VERBS_RE = /\b(?:reduced|increased|grew|saved|improved|delivered|shipped|achieved|closed|cut|shortened|lifted|boosted|doubled|tripled|accelerated|converted|retained|expanded|reached|drove|generated|earned|produced|won|resulting)\b/gi;
const SEQUENCE_RE = /\b(?:first|then|next|after that|finally|so i|i decided|i started|i proposed|i introduced|i created|i implemented|i ran|before|until|once)\b/gi;
const CONNECTOR_RE = /\b(?:because|so that|which meant|as a result|therefore|however|instead|first|then|next|finally|after that|the reason|that is why)\b/gi;
const STAKEHOLDER_RE = /\b(?:customer|customers|client|clients|team|manager|director|vp|executive|stakeholder|stakeholders|engineering|sales|marketing|finance|procurement|legal|security|partner|partners|founder|investor|board|users?|reps?|engineers?|account executives?|buyer|buyers|prospect|prospects|accounts?|leaders?)\b/gi;
const NONSENSE_RE = /\b(?:asdf+|qwer+|zxcv+|hjkl+|uiop+|blah+|lorem|ipsum|dolor|foo|bar|baz)\b/gi;

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
const tokens = (text: string) => (text || '').toLowerCase().match(/[a-z0-9']+/g) || [];
const countMatches = (text: string, re: RegExp) => (text.match(re) || []).length;

function stem(word: string): string {
  const w = word.toLowerCase();
  if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  for (const suffix of ['ing', 'ed', 'es', 's']) {
    if (w.endsWith(suffix) && w.length - suffix.length >= 4) return w.slice(0, -suffix.length);
  }
  return w;
}

function extractMetrics(text: string): string[] {
  const found = (text || '').match(STRONG_METRIC_RE) || [];
  return Array.from(new Set(found.map((m) => m.trim()).filter(Boolean)));
}

function isSubstantive(text: string): boolean {
  const raw = (text || '').trim();
  if (!raw) return false;
  const lower = raw.toLowerCase();
  if (['[blank]', '[silence]', '[music]', '[noise]'].includes(lower)) return false;
  const meaningful = tokens(lower).filter((w) => w.length > 2 && !FILLER_WORDS.has(w));
  if (meaningful.length < 6) return false;
  if (meaningful.length < 12 && /can you hear me|testing testing|mic check|audio test|are you there/i.test(lower)) return false;
  const nonsense = lower.match(NONSENSE_RE) || [];
  if (nonsense.length >= 2 || (nonsense.length > 0 && meaningful.length < 12)) return false;
  if (meaningful.length >= 8 && new Set(meaningful).size / meaningful.length < 0.35) return false;
  if (/(.)\1{5,}/i.test(lower)) return false;
  return true;
}

function questionCategory(question: string): string {
  const q = (question || '').toLowerCase();
  if (/introduce yourself|your background|walk me through your (?:background|experience)|tell me about yourself/.test(q)) return 'intro';
  if (/60[- ]?second.*pitch|pitch:|painful problem.*for whom|problem are you solving/.test(q)) return 'pitch';
  if (/moat|defensible|incumbents? copy|copying/.test(q)) return 'moat';
  if (/unit economics|gross margin|cac|payback|ltv|cost curve/.test(q)) return 'unit_economics';
  if (/customers? will pay|pay repeatedly|proves? customers|evidence.*pay|traction/.test(q)) return 'proof';
  if (/design partners|repeatable annual|annual contracts|first 10/.test(q)) return 'design_partners';
  if (/internal tool|no budget|already have/.test(q)) return 'no_budget';
  if (/security|procurement|discount/.test(q)) return 'procurement';
  if (/stalled|re-?open|goes dark|champion.*dark|quarter-end/.test(q)) return 'stalled';
  if (/missed|failure|failed|mistake|conflict|disagreement|difficult tradeoff/.test(q)) return 'failure';
  if (/45[- ]?second|value pitch|executive value|skeptical vp|value proposition/.test(q)) return 'value_pitch';
  return 'behavioral';
}

function buildModelAnswer(question: string, roleTitle: string, transcript: string, companyName: string): string {
  const category = questionCategory(question);
  const role = roleTitle || 'this role';
  const company = companyName || 'the target customer';
  const metrics = extractMetrics(transcript);
  const metric = metrics.length ? metrics.slice(0, 2).join(' and ') : '[add a measurable outcome]';

  switch (category) {
    case 'intro':
      return `I am a ${role} who turns ambiguous commercial problems into measurable outcomes. In my most recent role, I owned a priority initiative end to end: I diagnosed the real constraint, aligned stakeholders around a few leading indicators, and drove a tight execution cadence. The result was ${metric}. What I bring to this role is a repeatable operating pattern: ask sharper questions first, make tradeoffs explicit, and stay accountable for the number.`;
    case 'pitch':
      return `We help revenue teams and founders solve a painful workflow problem at a moment when buyers need a faster, more credible path to results. Today, teams rely on fragmented tools and manual handoffs that get slower and more expensive as volume grows. Our approach turns that workflow into a measurable outcome, and we have already demonstrated ${metric} with early customers. With this round, we will fund a focused go-to-market motion and prove repeatable expansion. The ask is tied directly to reaching the next proof point, not to adding headcount for its own sake.`;
    case 'moat':
      return `Our moat is not a single feature; it is the compounding loop between proprietary workflow data, switching costs, and speed of deployment. Every customer engagement improves our benchmarks and playbooks, which makes the next deployment faster and more accurate. Because we sit inside the daily workflow and connect to systems of record, ripping us out means recreating both the integration and the operating cadence. Early proof already shows ${metric}, and an incumbent would need years of focused execution to replicate that data and embedded process.`;
    case 'unit_economics':
      return `Our unit economics start with a clear value metric: customers pay for an outcome, not just seats. Today, our gross margin is [add margin %], and implementation cost is falling as onboarding becomes productized. CAC payback is [add payback period], with expansion coming from usage growth and additional teams after the first successful workflow. The proof point we watch is ${metric}; if payback lengthens, we slow spend and fix onboarding before scaling the channel.`;
    case 'proof':
      return `The strongest evidence that customers will pay repeatedly is not survey intent; it is repeat purchase behavior. I would show cohort retention, expansion after the first paid deployment, and the share of revenue from renewals or multi-year commitments. For a company like this, the proof is whether teams keep using the product in real workflows after the pilot and expand across teams. A credible proof point is ${metric}, paired with a clear payback period and a repeatable reason customers grow. That pattern demonstrates durable value rather than a one-off pilot.`;
    case 'design_partners':
      return `Moving from ten design partners to repeatable annual contracts requires turning bespoke help into a repeatable motion. I would cluster partners by use case and buying trigger, identify the two or three onboarding steps that actually predict activation, and package them into a standard deployment playbook. Then I would set qualification gates for annual-contract fit: a clear economic buyer, a measurable use case, and a defined security and procurement path. The result I would target is ${metric}, measured by annual contracts won within a set window rather than logos alone.`;
    case 'no_budget':
      return `When a buyer says they already have an internal tool and no budget, I treat it as a prioritization signal, not a rejection. I acknowledge the status quo, then ask what breaks first as volume or scrutiny increases, who absorbs the cost of that failure, and what would have to be true to reallocate spend. If the pain is urgent, I propose a narrow paid diagnostic or milestone-based pilot tied to one metric instead of discounting. If it is not urgent, I qualify out quickly. In the last stalled deal where I used that approach, the result was ${metric}.`;
    case 'stalled':
      return `When a deal stalls or my champion goes dark, I stop adding pressure and start diagnosing. I send a short note that makes it easy to say no: I recap the business case we agreed on, name the two likely blockers—priority or internal alignment—and offer a concrete next step. In parallel, I identify one other stakeholder who owns the metric and ask for a joint working session. In the last deal where I used that sequence, the result was ${metric}.`;
    case 'procurement':
      return `I handle security and procurement objections by separating risk from price. First, I ask which control or review is actually blocking approval and who signs off. Then I bring in the right technical owner early, map our documentation to their checklist, and agree a timeline for each remaining step. On discount pressure, I tie any concession to a clear trade—term length, volume, or a reference commitment—so we protect value. The result was ${metric}.`;
    case 'value_pitch':
      return `Most ${role} buyers I speak with are not short of features—they are short of a credible path to a business outcome. My opening is built around that gap: I name the cost of the status quo, ask two diagnostic questions to confirm where the handoff breaks, and connect one proof point to the specific metric the buyer owns. Then I propose a small, time-boxed next step tied to that metric. In practice, that approach moved ${metric}.`;
    case 'failure':
      return `In a recent project, we missed an important deadline because I underestimated a dependency and assumed another team was tracking it. I owned that gap immediately: I told stakeholders what slipped, rebuilt the plan around the real critical path, and set a daily checkpoint until we recovered. The result was ${metric}, and I changed my operating habit by mapping dependencies explicitly before committing to a date. The lesson stuck: ownership means surfacing risk early, not protecting a plan that no longer fits reality.`;
    default:
      return `In a recent ${role} situation, we faced a clear challenge: an important outcome was at risk and the team needed a sharper path forward. I owned the response by diagnosing the biggest constraint, aligning the key stakeholders on the tradeoff, and setting a short feedback loop so we could adjust quickly. I personally made the key decision, drove the execution cadence, and measured progress against one clear outcome. The result was ${metric}. The lesson I carry forward is to make the decision explicit, define how we will know it is working, and adjust before the deadline—not after.`;
  }
}

function buildBreakdown(weakest: string, metrics: string[], category: string): { whatToInclude: string; howToStructure: string; whyItWorks: string } {
  const methodExample = metrics[0] || '42% faster cycle time';
  const whatToInclude =
    weakest === 'evidence'
      ? `Add one verifiable before/after metric (for example, ${methodExample}) and state how you measured it; avoid unsupported claims like "a lot better".`
      : weakest === 'structure'
        ? 'State the constraint in one sentence, spend most of the answer on the specific decision you owned, and close with a result that answers the question.'
        : weakest === 'relevance'
          ? 'Tie each sentence back to the exact question asked; drop background that does not help the listener see your judgment or outcome.'
          : weakest === 'clarity'
            ? 'Lead with the headline, use shorter spoken sentences, and cut filler so the listener can follow your logic on the first pass.'
            : 'Keep only the details that change the outcome: one line of context, your key decisions, and the result—trim repetition and throat-clearing.';
  const howToStructure =
    ['pitch', 'moat', 'unit_economics', 'proof', 'design_partners'].includes(category)
      ? 'Use a tight founder arc: problem → insight → proof → ask. In 60-120 words, include one proof point and make the next milestone explicit.'
      : ['no_budget', 'stalled', 'procurement', 'value_pitch'].includes(category)
        ? 'Use pressure-test structure: acknowledge the objection → diagnose with 1-2 sharp questions → make a specific move → state the measurable next outcome.'
        : 'Use STAR without announcing the labels: 1 sentence of context, 2-3 sentences on the decision and action you personally owned, then 1 sentence with a concrete result.';
  const whyItWorks =
    {
      evidence: 'Hiring managers cannot verify impact without a number, timeframe, or concrete proof point.',
      structure: 'A clear arc lets the panel trace your ownership from context to result without guessing.',
      relevance: 'Senior evaluators reward answers that answer the exact question instead of a rehearsed story.',
      clarity: 'Spoken answers land faster when the main point is explicit and filler is removed.',
      conciseness: 'Tight answers signal executive judgment and leave room for a sharper follow-up.',
    }[weakest] || 'Specific, attributable evidence makes your judgment credible.';
  return { whatToInclude, howToStructure, whyItWorks };
}

export function evaluateLocally(
  questionText: string,
  transcript: string,
  roleTitle: string,
  _track = '',
  companyName = ''
): EvaluationResult {
  const clean = (transcript || '').trim();
  const modelAnswer = buildModelAnswer(questionText, roleTitle, clean, companyName);

  if (!isSubstantive(clean)) {
    return {
      transcript: clean,
      score: 0,
      dimensions: { clarity: 0, relevance: 0, structure: 0, evidence: 0, conciseness: 0 },
      feedback: "We didn't capture enough concrete detail yet. Share one specific situation, the action you owned, and the measurable result.",
      improvedAnswer: modelAnswer,
      coachingBreakdown: {
        whatToInclude: 'Name a concrete scenario, your personal decision, and the outcome.',
        howToStructure: 'Use a natural STAR flow: 1 sentence of context, 2-3 sentences on your action, 1 sentence of measurable impact.',
        whyItWorks: 'Evaluators score highest when they can trace individual ownership directly to an outcome.',
      },
      coachingMessage: 'Give it another pass with one concrete example and a measurable result.',
      followUpQuestion: `Can you walk me through one specific example from your ${roleTitle} experience and what changed because of your action?`,
      retryRequired: true,
      provider: 'browser_local_fallback',
      model: 'voxorix-star-rubric-local',
      latencyMs: 4,
    };
  }

  const lower = clean.toLowerCase();
  const toks = tokens(lower);
  const wordCount = toks.length;
  const category = questionCategory(questionText);
  const metrics = extractMetrics(clean);
  const strongMetricCount = metrics.length;
  const numericCount = new Set(clean.match(PLAIN_NUMBER_RE) || []).size;
  const ownershipHits = countMatches(clean, OWNERSHIP_RE);
  const usesFirstPerson = /\bi\b|\bmy\b/.test(lower);
  const sequenceHits = countMatches(clean, SEQUENCE_RE);
  const contextHits = countMatches(clean, CONTEXT_RE);
  const taskHits = countMatches(clean, TASK_RE);
  const resultHits = countMatches(clean, RESULT_RE);
  const resultVerbs = countMatches(clean, RESULT_VERBS_RE);
  const hasResult = resultHits > 0 || resultVerbs > 0;
  const connectors = countMatches(clean, CONNECTOR_RE);
  const fillerCount = countMatches(clean, FILLER_RE);
  const vagueCount = countMatches(clean, VAGUE_RE);
  const stakeholderCount = countMatches(clean, STAKEHOLDER_RE);
  const hasTimeframe = TIMEFRAME_RE.test(clean);

  const qWords = tokens(questionText).filter(
    (w) => w.length > 2 && !/^\d+$/.test(w) && !STOP_WORDS.has(w) && !FILLER_WORDS.has(w)
  );
  const qStems = new Set(qWords.map(stem));
  const answerVocab = new Set([...toks, ...toks.map(stem)]);
  let matched = 0;
  qStems.forEach((qw) => {
    const targets = new Set<string>([qw]);
    TOPIC_GROUPS.forEach((group) => {
      const groupStems = new Set(group.map(stem));
      if (groupStems.has(qw)) groupStems.forEach((g) => targets.add(g));
    });
    if ([...targets].some((t) => answerVocab.has(t))) matched += 1;
  });
  const keywordRatio = qStems.size ? Math.min(1, (matched / Math.max(1, Math.min(qStems.size, 6))) * 1.15) : 0.6;
  const signalRatio = Math.min(
    1,
    (Math.min(ownershipHits, 2) * 0.5 + Math.min(strongMetricCount, 2) * 0.5 + Math.min(resultHits + resultVerbs, 1)) / 2.5
  );

  const sentences = clean.split(/[.!?]+/).filter((s) => s.trim());
  const avgSentence = wordCount / Math.max(1, sentences.length);
  const lengthComponent =
    wordCount >= 45 && wordCount <= 120 ? 25 : (wordCount >= 28 && wordCount < 45) || (wordCount > 120 && wordCount <= 150) ? 20 : wordCount >= 16 && wordCount < 28 ? 14 : 8;
  const sentenceComponent = avgSentence >= 8 && avgSentence <= 26 ? 20 : avgSentence >= 5 && avgSentence <= 32 ? 14 : 8;
  const connectorComponent = Math.min(20, 4 + connectors * 4);
  const ownershipComponent = ownershipHits ? 10 : usesFirstPerson ? 5 : 2;
  const fillerPenalty = Math.min(22, fillerCount * 3) + Math.min(6, Math.floor((fillerCount / Math.max(1, wordCount)) * 100));
  const vaguePenalty = Math.min(8, vagueCount * 2);
  const clarity = clamp(20 + lengthComponent + sentenceComponent + connectorComponent + ownershipComponent - fillerPenalty - vaguePenalty);

  let relevance = qStems.size
    ? 22 + keywordRatio * 46 + signalRatio * 20 + (wordCount >= 25 ? 8 : 0)
    : 55 + (wordCount >= 25 ? 15 : 0) + (metrics.length ? 10 : 0);
  if (qStems.size && keywordRatio < 0.15) relevance = Math.min(relevance, 58);
  relevance = clamp(relevance);

  const contextScore = Math.min(1, (Math.min(contextHits, 1) + Math.min(taskHits, 1)) / 2) * 18;
  const actionScore = Math.min(1, (Math.min(ownershipHits, 2) * 0.6 + Math.min(sequenceHits, 2) * 0.4) / 2) * 30;
  let structure = clamp(
    12 + contextScore + actionScore + (hasResult ? 22 : 0) + (hasResult && strongMetricCount ? 8 : 0) + Math.min(10, sequenceHits * 3)
  );
  if (!hasResult) structure = Math.min(structure, 58);
  if (ownershipHits === 0) structure = Math.min(structure, 60);

  const metricComponent = strongMetricCount ? (Math.min(strongMetricCount, 3) / 3) * 42 : (Math.min(numericCount, 3) / 3) * 18;
  let evidence = clamp(
    8 +
      metricComponent +
      (hasTimeframe ? 12 : 0) +
      (Math.min(stakeholderCount, 3) / 3) * 14 +
      (hasResult && (ownershipHits || strongMetricCount) ? 12 : hasResult ? 4 : 0) +
      (strongMetricCount && stakeholderCount ? 8 : 0)
  );
  if (strongMetricCount === 0) evidence = Math.min(evidence, 52);

  const qLower = questionText.toLowerCase();
  let idealMin = 35;
  let idealMax = 110;
  if (/60-second|60 second/.test(qLower)) {
    idealMin = 90;
    idealMax = 165;
  } else if (/45-second|45 second/.test(qLower)) {
    idealMin = 65;
    idealMax = 125;
  } else if (/concise|brief/.test(qLower)) {
    idealMin = 30;
    idealMax = 85;
  }
  let conciseness =
    wordCount >= idealMin && wordCount <= idealMax
      ? 95
      : wordCount < idealMin
        ? Math.max(25, 95 - (idealMin - wordCount) * 1.4)
        : Math.max(35, 95 - (wordCount - idealMax) * 0.7);
  conciseness = clamp(conciseness - Math.min(25, fillerCount * 3) - Math.min(8, vagueCount * 2));

  let overall = clamp(clarity * 0.2 + relevance * 0.22 + structure * 0.25 + evidence * 0.23 + conciseness * 0.1);
  if (wordCount < 14) overall = Math.min(overall, 38);
  if (ownershipHits === 0) overall = Math.min(overall, 66);
  if (strongMetricCount === 0) overall = Math.min(overall, 78);

  const dims = { clarity, relevance, structure, evidence, conciseness };
  const weakest = (Object.keys(dims) as Array<keyof typeof dims>).reduce((a, b) => (dims[b] < dims[a] ? b : a));
  const coachingMessage =
    overall < 40
      ? 'Thin signal. Rebuild around one concrete example with a decision you owned and a measurable result.'
      : overall < 60
        ? `Developing answer. Your fastest gain is ${weakest}: tighten that dimension before adding more detail.`
        : overall < 75
          ? `Solid answer. Sharpening ${weakest} will move this into top-decile territory.`
          : overall < 87
            ? `Strong answer. Polish ${weakest} for an executive-ready finish.`
            : 'Executive-ready. Clear ownership, specific evidence, and a disciplined close.';

  const strengths: string[] = [];
  const gaps: string[] = [];
  if (structure >= 70) strengths.push('Your answer follows a clear arc from context to action and result.');
  else if (clarity >= 70) strengths.push('Your answer is easy to follow in a live conversation.');
  if (metrics.length) strengths.push(`You anchored the outcome with concrete evidence (${metrics[0]}).`);
  else if (evidence >= 65) strengths.push('You used credible evidence and outcome language.');
  if (ownershipHits) strengths.push('You made your personal ownership explicit.');
  if (!strengths.length) strengths.push('You gave the panel a starting point, but the signal is still thin.');
  if (!metrics.length) gaps.push('The result needs a verifiable metric (%, $, time saved, volume, or adoption) rather than a general claim.');
  if (!ownershipHits) gaps.push("Use 'I decided…' or 'I led…' to separate your contribution from what the team did.");
  if (structure < 65) gaps.push('Move faster from context to the decision you owned, then land on the result.');
  if (relevance < 60) gaps.push('Tie the example more directly to what the question actually asks.');
  if (clarity < 65) gaps.push('Shorten sentences and cut filler so the main point lands in the first 15 seconds.');
  if (wordCount > idealMax + 25) gaps.push('Trim the setup; spend more of the answer on your decision and outcome.');
  if (!gaps.length) gaps.push('Sharpen the weakest dimension with one more specific detail or tradeoff.');

  const followUpQuestion = !metrics.length
    ? 'You described the action—what exact metric moved because of your decision, and how did you measure it?'
    : ownershipHits === 0
      ? 'Which decision in that story was yours personally, and what would you do differently next time?'
      : ['pitch', 'moat', 'unit_economics', 'proof', 'design_partners'].includes(category)
        ? 'Which assumption in that story would a skeptical investor challenge first, and what evidence would you bring?'
        : ['no_budget', 'stalled', 'procurement', 'value_pitch'].includes(category)
          ? 'If the buyer still says no after that, what would you ask next to separate a real blocker from a polite stall?'
          : overall >= 78
            ? 'What tradeoff did you reject to get that result, and how would your approach change at 10x scale?'
            : 'How much of that result was directly attributable to your decision versus the team or market tailwinds?';

  return {
    transcript: clean,
    score: overall,
    dimensions: dims,
    feedback: `${strengths[0]} ${gaps[0]}`,
    improvedAnswer: modelAnswer,
    coachingBreakdown: buildBreakdown(weakest, metrics, category),
    coachingMessage,
    followUpQuestion,
    retryRequired: false,
    provider: 'browser_local_fallback',
    model: 'voxorix-star-rubric-local',
    latencyMs: 6,
  };
}
