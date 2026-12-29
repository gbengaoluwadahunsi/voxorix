export interface Interviewer {
  id: 'maya' | 'jonas' | 'amina';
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
  category: 'Core' | 'Enterprise & B2B' | 'High-Stakes';
  accent: string;
}

export interface QuestionItem {
  id: number;
  text: string;
  role: string;
  interviewerId: 'maya' | 'jonas' | 'amina';
  type: 'introduction' | 'behavioral' | 'technical';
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
    id: 'amina',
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
    id: 'technical',
    title: 'Technical & Systems Panel',
    desc: 'Multi-interviewer architecture, tradeoffs, and production deep-dives.',
    badge: 'PANEL',
    category: 'Core',
    accent: '#6E7BFF',
  },
  {
    id: 'pitch',
    title: 'Investor Pitch Defense',
    desc: 'Defend moat, unit economics, and GTM against skeptical VC probes.',
    badge: 'HIGH-STAKES',
    category: 'High-Stakes',
    accent: '#F59E0B',
  },
  {
    id: 'sales_enablement',
    title: 'Enterprise Sales Drills',
    desc: 'Live objection-handling for revenue teams against tough enterprise buyers.',
    badge: 'B2B',
    category: 'Enterprise & B2B',
    accent: '#10E59B',
  },
  {
    id: 'oral_boards',
    title: 'Medical & Legal Oral Boards',
    desc: 'High-precision case defense under strict board-style follow-up pressure.',
    badge: 'VERTICAL',
    category: 'High-Stakes',
    accent: '#FB7185',
  },
  {
    id: 'cohort_readiness',
    title: 'University & Cohort Eval',
    desc: 'Standardized readiness benchmarking for bootcamps, universities, and cohorts.',
    badge: 'INSTITUTION',
    category: 'Enterprise & B2B',
    accent: '#38BDF8',
  },
  {
    id: 'crisis_comms',
    title: 'Executive Media & Crisis',
    desc: 'Boardroom & press briefings where clarity under pressure matters most.',
    badge: 'EXEC',
    category: 'High-Stakes',
    accent: '#A78BFA',
  },
];

export const ROLES = [
  'Software Engineer',
  'Enterprise Account Executive',
  'Founder / Pitch',
  'Medical / Legal Candidate',
  'Executive / Spokesperson',
  'Cohort Graduate',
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
  if (score >= 82) {
    return {
      label: 'Offer-Ready · Top Decile',
      percentile: 'Top 10% benchmark',
      summary: 'High causal ownership, crisp pacing, and quantified impact aligned with senior hiring bars.',
      color: '#10E59B',
    };
  }
  if (score >= 65) {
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
    oral_boards: [
      'Summarize the core presenting case, differential priorities, and immediate risk factors.',
      'Defend your primary decision: what alternative did you rule out and on what evidence?',
      'A critical constraint changes mid-case. How do you adapt your protocol under time pressure?',
      'Walk me through the ethical or compliance boundary in this scenario.',
      'State your final recommendation and the exact outcome metric you will monitor.',
    ],
    crisis_comms: [
      'Give a 60-second opening statement addressing a high-severity customer-facing incident.',
      'A journalist presses you on whether leadership knew about the risk earlier. Respond directly.',
      'How do you align board members, customers, and employees when facts are still evolving?',
      'Defend the hardest tradeoff you made during the response without sounding defensive.',
      'What concrete accountability measures ensure this never repeats?',
    ],
    cohort_readiness: [
      'Introduce yourself clearly in 60 seconds, highlighting your strongest shipped project.',
      'Walk me through a technical or analytical problem you solved from ambiguity to measurable result.',
      'Tell me about critical feedback you received and how your execution changed afterward.',
      'Describe a team conflict or deadline crunch and the specific action you owned.',
      'Why are you ready to deliver value in your target role from week one?',
    ],
  };

  const roleBanks: Record<string, string[]> = {
    'Software Engineer': [
      'Give me a concise overview of your engineering background and the systems you are proudest of shipping.',
      'Walk me through the hardest production incident or debugging challenge you personally led.',
      'Describe a major architectural tradeoff you made between velocity, reliability, and cost.',
      'How do you keep a real-time service responsive under unpredictable latency spikes?',
      'Tell me about a time you influenced an engineering decision without direct authority.',
    ],
  };

  let list =
    trackBanks[track] ||
    roleBanks[role] || [
      `Give me a concise overview of your background for ${role}.`,
      `Walk me through a high-impact outcome that proves you are ready for ${role}.`,
      'Describe a difficult tradeoff or disagreement you navigated on a recent project.',
      'How do you prioritize competing urgent goals when resources are constrained?',
      `Why is ${companyName || 'this opportunity'} the right next chapter for you?`,
    ];

  if (companyName && !trackBanks[track]) {
    list = [...list.slice(0, -1), `Why is ${companyName} the right place for your next chapter as a ${role}?`];
  }

  const order: Array<'maya' | 'jonas' | 'amina'> =
    style.toLowerCase() === 'challenging'
      ? ['jonas', 'amina', 'maya']
      : style.toLowerCase() === 'supportive'
        ? ['maya', 'amina', 'jonas']
        : ['maya', 'jonas', 'amina'];

  const count = length === 'quick' ? 3 : 5;
  return list.slice(0, count).map((text, idx) => ({
    id: idx + 1,
    text,
    role,
    interviewerId: mode === 'PANEL' ? order[idx % order.length] : order[0],
    type: idx === 0 ? 'introduction' : track === 'technical' || track === 'pitch' || track === 'oral_boards' ? 'technical' : 'behavioral',
  }));
}
