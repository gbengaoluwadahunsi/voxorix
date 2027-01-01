import type { DeliveryMetrics } from './delivery';

export interface Interviewer {
  id: 'maya' | 'jonas' | 'sophia';
  name: string;
  title: string;
  style: string;
  avatar: string;
  bio: string;
  accent: string;
}

export interface Track {
  id: string;
  title: string;
  desc: string;
  badge: string;
  category: 'Enterprise & B2B' | 'High-Stakes';
  accent: string;
}

export interface QuestionItem {
  id: number;
  text: string;
  role: string;
  interviewerId: 'maya' | 'jonas' | 'sophia';
  type: 'introduction' | 'behavioral' | 'technical';
  isFollowUp?: boolean;
}

export interface EvaluationResult {
  transcript: string;
  score: number;
  dimensions: {
    clarity: number;
    relevance: number;
    structure: number;
    evidence: number;
    conciseness: number;
  };
  feedback: string;
  improvedAnswer: string;
  coachingBreakdown: {
    whatToInclude: string;
    howToStructure: string;
    whyItWorks: string;
  };
  coachingMessage: string;
  followUpQuestion: string;
  retryRequired: boolean;
  provider: string;
  model: string;
  latencyMs: number;
  delivery?: DeliveryMetrics;
}

export interface SessionRecord {
  id: string;
  role: string;
  track: string;
  companyName: string;
  score: number;
  answered: number;
  total: number;
  date: string;
  questions: QuestionItem[];
  answers: EvaluationResult[];
  provider: string;
}

export const INTERVIEWERS: Interviewer[] = [
  {
    id: 'maya',
    name: 'Maya Lin',
    title: 'VP of People',
    style: 'Warm & structured',
    avatar: '/assets/interviewer_maya_3d.jpg',
    bio: 'Focuses on leadership signal, collaboration clarity, and stakeholder influence.',
    accent: '#10E59B',
  },
  {
    id: 'jonas',
    name: 'Jonas Becker',
    title: 'Engineering Director',
    style: 'Direct & outcome-led',
    avatar: '/assets/interviewer_jonas_3d.jpg',
    bio: 'Probes ownership, execution tradeoffs, failure recovery, and hard metrics.',
    accent: '#6E7BFF',
  },
  {
    id: 'sophia',
    name: 'Sophia Patel',
    title: 'Principal Architect',
    style: 'Analytical & deep',
    avatar: '/assets/interviewer_sophia_3d.jpg',
    bio: 'Evaluates systems thinking, precision, and real-world clarity under pressure.',
    accent: '#38BDF8',
  },
];

export const TRACKS: Track[] = [
  {
    id: 'sales_enablement',
    title: 'Enterprise Sales Drills',
    desc: 'Objection handling, procurement stalls, and deal recovery for enterprise revenue teams.',
    badge: 'B2B',
    category: 'Enterprise & B2B',
    accent: '#10E59B',
  },
  {
    id: 'pitch',
    title: 'Investor Pitch Defense',
    desc: 'Defend your moat, unit economics, and GTM under skeptical partner-meeting pressure.',
    badge: 'HIGH-STAKES',
    category: 'High-Stakes',
    accent: '#F59E0B',
  },
];

export const ROLES = [
  'Enterprise Account Executive',
  'Sales Leader',
  'Founder / Pitch',
  'Chief Revenue Officer',
];

export function getInterviewerById(id?: string): Interviewer {
  return INTERVIEWERS.find((i) => i.id === id) || INTERVIEWERS[0];
}

export function calibratedBandForScore(score: number): {
  label: string;
  percentile: string;
  summary: string;
  color: string;
} {
  if (score >= 86) {
    return {
      label: 'Offer-Ready · Top Decile',
      percentile: 'Top 10% benchmark',
      summary: 'High causal ownership, crisp pacing, and quantified impact aligned with senior hiring bars.',
      color: '#10E59B',
    };
  }
  if (score >= 70) {
    return {
      label: 'Competitive · Pass Threshold',
      percentile: 'Top 30% benchmark',
      summary: 'Solid structure and relevance. Tightening one metric or tradeoff will push into top decile.',
      color: '#6E7BFF',
    };
  }
  if (score > 0) {
    return {
      label: 'Developing · Needs Calibration',
      percentile: 'Below target bar',
      summary: 'Anchor answers with explicit personal decisions ("I decided...") and measurable outcomes.',
      color: '#F59E0B',
    };
  }
  return {
    label: 'Uncalibrated',
    percentile: 'No scored responses',
    summary: 'Complete at least one substantive response to compute your calibrated readiness band.',
    color: '#64748B',
  };
}

export function buildLocalQuestions(
  role: string,
  track: string,
  length: 'quick' | 'standard',
  style: string,
  mode: 'SINGLE' | 'PANEL',
  companyName: string
): QuestionItem[] {
  const trackBanks: Record<string, string[]> = {
    pitch: [
      'Give me your 60-second pitch: what painful problem are you solving, for whom, and why now?',
      'What is your deepest defensible moat that prevents incumbents from copying you in six months?',
      'Walk me through your unit economics, gross margin path, and customer acquisition payback.',
      'What hard evidence proves customers will pay repeatedly—not just run a pilot?',
      'How do you turn your first 10 design partners into repeatable annual contracts?',
    ],
    sales_enablement: [
      'Give me your 45-second executive value pitch for a skeptical VP of Engineering.',
      'Your prospect says: "We already have an internal tool and no budget." How do you respond right now?',
      'Walk me through a stalled enterprise deal you re-opened and the exact lever that moved it.',
      'How do you handle a security or procurement objection without discounting?',
      'A champion goes dark two weeks before quarter-end. What is your next move?',
    ],
  };

  let list =
    trackBanks[track] || [
      `Give me a concise overview of your background for ${role}.`,
      `Walk me through a high-impact outcome that proves you are ready for ${role}.`,
      'Describe a difficult tradeoff or disagreement you navigated on a recent project.',
      'How do you prioritize competing urgent goals when resources are constrained?',
      `Why is ${companyName || 'this opportunity'} the right next chapter for you?`,
    ];

  if (companyName && !trackBanks[track]) {
    list = [...list.slice(0, -1), `Why is ${companyName} the right place for your next chapter as a ${role}?`];
  }

  const order: Array<'maya' | 'jonas' | 'sophia'> =
    style.toLowerCase() === 'challenging'
      ? ['jonas', 'sophia', 'maya']
      : style.toLowerCase() === 'supportive'
        ? ['maya', 'sophia', 'jonas']
        : ['maya', 'jonas', 'sophia'];

  const count = length === 'quick' ? 3 : 5;
  return list.slice(0, count).map((text, idx) => ({
    id: idx + 1,
    text,
    role,
    interviewerId: mode === 'PANEL' ? order[idx % order.length] : order[0],
    type: idx === 0 ? 'introduction' : track === 'pitch' ? 'technical' : 'behavioral',
  }));
}
