import type { DeliveryMetrics, WordTiming } from './delivery';
export type { DeliveryMetrics, WordTiming };
import type { EvaluationResult, QuestionItem, SessionRecord } from './models';

const API_BASE = ((import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_BASE_URL || '').replace(/\/+$/, '');

function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

export const AUTH_TOKEN_KEY = 'voxorix_auth_token_v1';

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(AUTH_TOKEN_KEY, token);
    else localStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {
    // storage unavailable
  }
}

function authHeaders(base: Record<string, string> = {}): Record<string, string> {
  const token = getAuthToken();
  return token ? { ...base, Authorization: `Bearer ${token}` } : base;
}

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { detail?: unknown };
    if (typeof data.detail === 'string') return data.detail;
    if (Array.isArray(data.detail) && data.detail.length) {
      const first = data.detail[0] as { msg?: string };
      if (first?.msg) return String(first.msg);
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export interface GatewayHealth {
  online: boolean;
  gatewayService: string;
  inferenceOnline: boolean;
  inferenceMode: string;
  activeModel: string;
  rivaConfigured: boolean;
  a2fConfigured: boolean;
  uptimeSec: number;
  totalRequests: number;
}

export interface StackLayer {
  layer: string;
  component: string;
  env_var: string;
  active: boolean;
}

export interface AuthUser {
  id: number;
  email: string;
  name: string;
  email_verified?: boolean;
}

export interface AuthResult {
  ok: boolean;
  token?: string;
  user?: AuthUser;
  error?: string;
  verificationSent?: boolean;
  devLink?: string;
  message?: string;
}

export interface AuthMessageResult {
  ok: boolean;
  message?: string;
  error?: string;
  devLink?: string;
  verificationSent?: boolean;
  alreadyVerified?: boolean;
}

export async function fetchGatewayHealth(): Promise<GatewayHealth> {
  try {
    const res = await fetch(apiUrl('/healthz'), { signal: AbortSignal.timeout(2500) });
    if (!res.ok) throw new Error('offline');
    const data = await res.json();
    const up = data.upstream || data;
    const nim = up.nvidia_nim || {};
    const pipe = up.pipeline || {};
    return {
      online: data.status === 'ok',
      gatewayService: data.service || 'voxorix-inference-py',
      inferenceOnline: data.upstream_ok !== undefined ? Boolean(data.upstream_ok) : data.status === 'ok',
      inferenceMode: nim.mode || 'hybrid_fallback',
      activeModel: nim.model || 'voxorix-star-rubric-v1',
      rivaConfigured: Boolean(pipe.asr?.configured),
      a2fConfigured: Boolean(pipe.avatar?.configured),
      uptimeSec: data.uptime_sec || 0,
      totalRequests: data.stats?.total_requests ?? data.evaluations_total ?? 0,
    };
  } catch {
    return {
      online: false,
      gatewayService: 'offline',
      inferenceOnline: false,
      inferenceMode: 'browser_local_fallback',
      activeModel: 'voxorix-star-rubric-local',
      rivaConfigured: false,
      a2fConfigured: false,
      uptimeSec: 0,
      totalRequests: 0,
    };
  }
}

export async function fetchModelStack(): Promise<StackLayer[] | null> {
  try {
    const res = await fetch(apiUrl('/api/v1/models'), { signal: AbortSignal.timeout(2500) });
    if (!res.ok) return null;
    const data = await res.json();
    return data.recommended_nvidia_stack || null;
  } catch {
    return null;
  }
}

async function authRequest(path: string, body: Record<string, string>): Promise<AuthResult> {
  try {
    const res = await fetch(apiUrl(path), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return { ok: false, error: await readError(res, 'Authentication failed') };
    const data = (await res.json()) as {
      token?: string;
      user?: AuthUser;
      verification_sent?: boolean;
      dev_link?: string;
      message?: string;
    };
    return {
      ok: true,
      token: data.token,
      user: data.user,
      verificationSent: data.verification_sent,
      devLink: data.dev_link,
      message: data.message,
    };
  } catch {
    return { ok: false, error: 'Could not reach the account service. Please try again.' };
  }
}

async function authMessageRequest(
  path: string,
  body: Record<string, string> | null,
  withAuth = false
): Promise<AuthMessageResult> {
  try {
    const res = await fetch(apiUrl(path), {
      method: 'POST',
      headers: withAuth ? authHeaders({ 'Content-Type': 'application/json' }) : { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return { ok: false, error: await readError(res, 'Request failed. Please try again.') };
    const data = (await res.json()) as {
      message?: string;
      dev_link?: string;
      verification_sent?: boolean;
      already_verified?: boolean;
    };
    return {
      ok: true,
      message: data.message,
      devLink: data.dev_link,
      verificationSent: data.verification_sent,
      alreadyVerified: data.already_verified,
    };
  } catch {
    return { ok: false, error: 'Could not reach the account service. Please try again.' };
  }
}

export function registerUser(email: string, password: string, name: string): Promise<AuthResult> {
  return authRequest('/api/v1/auth/register', { email, password, name });
}

export function loginUser(email: string, password: string): Promise<AuthResult> {
  return authRequest('/api/v1/auth/login', { email, password });
}

export function verifyEmailToken(token: string): Promise<AuthResult> {
  return authRequest('/api/v1/auth/verify-email', { token });
}

export function verifyMagicLink(token: string): Promise<AuthResult> {
  return authRequest('/api/v1/auth/magic-link/verify', { token });
}

export function requestPasswordReset(email: string): Promise<AuthMessageResult> {
  return authMessageRequest('/api/v1/auth/forgot-password', { email });
}

export function resetPassword(token: string, password: string): Promise<AuthMessageResult> {
  return authMessageRequest('/api/v1/auth/reset-password', { token, password });
}

export function requestMagicLink(email: string): Promise<AuthMessageResult> {
  return authMessageRequest('/api/v1/auth/magic-link', { email });
}

export function resendVerificationEmail(): Promise<AuthMessageResult> {
  return authMessageRequest('/api/v1/auth/resend-verification', null, true);
}

export async function fetchMe(): Promise<AuthUser | null> {
  const token = getAuthToken();
  if (!token) return null;
  try {
    const res = await fetch(apiUrl('/api/v1/auth/me'), {
      headers: authHeaders(),
      signal: AbortSignal.timeout(5000),
    });
    if (res.status === 401) {
      setAuthToken(null);
      return null;
    }
    if (!res.ok) return null;
    const data = (await res.json()) as { user?: AuthUser };
    return data.user || null;
  } catch {
    return null;
  }
}

export async function logoutUser(): Promise<void> {
  const token = getAuthToken();
  if (!token) return;
  try {
    await fetch(apiUrl('/api/v1/auth/logout'), {
      method: 'POST',
      headers: authHeaders(),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // local token is still cleared below
  }
  setAuthToken(null);
}

export async function deleteAccount(password: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(apiUrl('/api/v1/auth/delete-account'), {
      method: 'POST',
      headers: { ...authHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ password, confirm: 'DELETE' }),
      signal: AbortSignal.timeout(20000),
    });
    if (res.ok) {
      setAuthToken(null);
      return { ok: true };
    }
    const body = await res.json().catch(() => ({ detail: 'Account deletion failed.' }));
    return { ok: false, error: body.detail || 'Account deletion failed.' };
  } catch {
    return { ok: false, error: 'Network error. Please try again.' };
  }
}

export async function exportMyData(): Promise<Blob | null> {
  try {
    const res = await fetch(apiUrl('/api/v1/auth/export-data'), {
      method: 'GET',
      headers: authHeaders(),
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) return null;
    return await res.blob();
  } catch {
    return null;
  }
}

export interface BillingStatus {
  provider: string;
  configured: boolean;
  webhook_configured: boolean;
  enforce: boolean;
  price_label: string;
  plan_name: string;
  authenticated: boolean;
  plan: 'pro' | 'free';
  active: boolean;
  status: string;
  current_period_end: string | null;
  has_customer: boolean;
}

export async function fetchBillingStatus(): Promise<BillingStatus | null> {
  try {
    const res = await fetch(apiUrl('/api/v1/billing/status'), {
      headers: authHeaders(),
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    return (await res.json()) as BillingStatus;
  } catch {
    return null;
  }
}

export async function createCheckoutSession(): Promise<{ ok: boolean; url?: string; error?: string }> {
  try {
    const res = await fetch(apiUrl('/api/v1/billing/checkout'), {
      method: 'POST',
      headers: authHeaders(),
      signal: AbortSignal.timeout(15000),
    });
    if (res.status === 401) return { ok: false, error: 'Sign in to upgrade to Pro Pilot.' };
    if (!res.ok) return { ok: false, error: await readError(res, 'Could not start checkout.') };
    const data = (await res.json()) as { url?: string };
    if (!data.url) return { ok: false, error: 'Checkout did not return a redirect URL.' };
    return { ok: true, url: data.url };
  } catch {
    return { ok: false, error: 'Could not reach billing. Please try again.' };
  }
}

export async function createBillingPortalSession(): Promise<{ ok: boolean; url?: string; error?: string }> {
  try {
    const res = await fetch(apiUrl('/api/v1/billing/portal'), {
      method: 'POST',
      headers: authHeaders(),
      signal: AbortSignal.timeout(15000),
    });
    if (res.status === 401) return { ok: false, error: 'Sign in to manage billing.' };
    if (!res.ok) return { ok: false, error: await readError(res, 'Could not open billing portal.') };
    const data = (await res.json()) as { url?: string };
    if (!data.url) return { ok: false, error: 'Billing portal did not return a redirect URL.' };
    return { ok: true, url: data.url };
  } catch {
    return { ok: false, error: 'Could not reach billing. Please try again.' };
  }
}

export interface CreateRemoteSessionResult {
  ok: boolean;
  session?: { session_id?: string; questions?: QuestionItem[] };
  error?: string;
  paymentRequired?: boolean;
  authRequired?: boolean;
}

export async function createRemoteSession(payload: {
  role_title: string;
  track: string;
  difficulty: string;
  length: 'quick' | 'standard';
  style: string;
  mode: 'SINGLE' | 'PANEL';
  company_name: string;
  context: string;
}): Promise<CreateRemoteSessionResult> {
  try {
    const res = await fetch(apiUrl('/api/v1/sessions'), {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20000),
    });
    if (res.status === 402) {
      return { ok: false, paymentRequired: true, error: await readError(res, 'Pro Pilot subscription required.') };
    }
    if (res.status === 401) {
      return { ok: false, authRequired: true, error: await readError(res, 'Sign in required.') };
    }
    if (!res.ok) return { ok: false, error: await readError(res, 'Could not create session.') };
    const session = (await res.json()) as { session_id?: string; questions?: QuestionItem[] };
    return { ok: true, session };
  } catch {
    return { ok: false, error: 'offline' };
  }
}

const ttsCache = new Map<string, string>();
const ttsInFlight = new Map<string, Promise<string | null>>();

export async function fetchTtsAudio(text: string, interviewerId: string): Promise<string | null> {
  const key = `${interviewerId}::${text}`;
  const cached = ttsCache.get(key);
  if (cached) return cached;

  const existing = ttsInFlight.get(key);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const res = await fetch(apiUrl('/api/v1/tts'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, interviewer_id: interviewerId }),
        // NeuTTS Mini 1 downloads a ~160 MB model on first use; give it headroom
        // on cold starts. Steady-state responses still land in well under a second.
        signal: AbortSignal.timeout(45000),
      });
      if (!res.ok) return null;
      const blob = await res.blob();
      if (!blob || blob.size < 200) return null;
      const url = URL.createObjectURL(blob);
      ttsCache.set(key, url);
      return url;
    } catch {
      return null;
    } finally {
      ttsInFlight.delete(key);
    }
  })();

  ttsInFlight.set(key, promise);
  return promise;
}

export function prefetchTtsAudio(text: string, interviewerId: string): void {
  if (!text) return;
  void fetchTtsAudio(text, interviewerId);
}

export interface ContextExtraction {
  ok: boolean;
  filename?: string;
  text?: string;
  chars?: number;
  truncated?: boolean;
  error?: string;
}

export async function extractContextFile(file: File): Promise<ContextExtraction> {
  try {
    const form = new FormData();
    form.append('file', file);
    const res = await fetch(apiUrl('/api/v1/extract-context'), {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) {
      return { ok: false, error: await readError(res, 'Could not read that file. Paste the key text instead.') };
    }
    const data = (await res.json()) as {
      filename?: string;
      text?: string;
      chars?: number;
      truncated?: boolean;
    };
    if (!data.text || !data.text.trim()) {
      return { ok: false, error: 'No readable text found in that file. Paste the key text instead.' };
    }
    return {
      ok: true,
      filename: data.filename,
      text: data.text,
      chars: data.chars ?? data.text.length,
      truncated: Boolean(data.truncated),
    };
  } catch {
    return { ok: false, error: 'Could not reach the upload service. Paste the key text instead.' };
  }
}

export interface TranscribeResult {
  text: string;
  provider: string;
  words: WordTiming[];
  latencyMs: number;
  delivery?: DeliveryMetrics;
}

export async function transcribeAudioBlob(blob: Blob, language = 'en'): Promise<TranscribeResult | null> {
  try {
    const form = new FormData();
    form.append('file', blob, 'answer.webm');
    form.append('language', language);
    const res = await fetch(apiUrl('/api/v1/transcribe'), {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      text?: string;
      provider?: string;
      latency_ms?: number;
      words?: Array<{ word?: string; text?: string; start?: number; end?: number }>;
      delivery?: DeliveryMetrics;
    };
    if (!data.text || data.provider === 'unavailable') return null;
    const words: WordTiming[] = Array.isArray(data.words)
      ? data.words
          .map((w) => ({
            word: String(w.word ?? w.text ?? ''),
            start: Number(w.start ?? 0),
            end: Number(w.end ?? 0),
          }))
          .filter((w) => w.word.trim().length > 0)
      : [];
    return {
      text: data.text,
      provider: data.provider || 'telegram_tinyasr',
      words,
      latencyMs: Number(data.latency_ms ?? 0),
      delivery: data.delivery,
    };
  } catch {
    return null;
  }
}

function mapEvaluationPayload(
  data: Record<string, any>,
  fallbackTranscript: string,
  fallbackDelivery?: DeliveryMetrics
): EvaluationResult {
  return {
    transcript: data.transcript || fallbackTranscript,
    score: data.score ?? 0,
    dimensions: data.dimensions,
    feedback: data.feedback || '',
    improvedAnswer: data.improved_answer || '',
    coachingBreakdown: {
      whatToInclude: data.coaching_breakdown?.what_to_include || '',
      howToStructure: data.coaching_breakdown?.how_to_structure || '',
      whyItWorks: data.coaching_breakdown?.why_it_works || '',
    },
    coachingMessage: data.coaching_message || '',
    followUpQuestion: data.follow_up_question || '',
    retryRequired: Boolean(data.retry_required),
    provider: data.inference_meta?.provider || 'fastapi',
    model: data.inference_meta?.model || 'voxorix-star-rubric-v1',
    latencyMs: data.inference_meta?.latency_ms ?? 0,
    delivery: (data.delivery as DeliveryMetrics | null) || fallbackDelivery,
  };
}

export async function evaluateRemoteAnswer(payload: {
  session_id: string;
  question_id: number;
  question_text: string;
  transcript: string;
  role_title: string;
  track: string;
  company_name: string;
  context?: string;
  delivery?: DeliveryMetrics;
}) {
  try {
    const res = await fetch(apiUrl('/api/v1/evaluate'), {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(25000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return mapEvaluationPayload(data, payload.transcript, payload.delivery);
  } catch {
    return null;
  }
}

export async function evaluateRemoteAnswerStream(
  payload: {
    session_id: string;
    question_id: number;
    question_text: string;
    transcript: string;
    role_title: string;
    track: string;
    company_name: string;
    context?: string;
    delivery?: DeliveryMetrics;
  },
  onStatus?: (message: string) => void
): Promise<EvaluationResult | null> {
  try {
    const res = await fetch(apiUrl('/api/v1/evaluate/stream'), {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok || !res.body) {
      return evaluateRemoteAnswer(payload);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let finalEval: EvaluationResult | null = null;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const frames = buffer.split('\n\n');
      buffer = frames.pop() || '';
      for (const frame of frames) {
        for (const line of frame.split('\n')) {
          if (!line.startsWith('data:')) continue;
          try {
            const evt = JSON.parse(line.slice(5).trim()) as {
              event?: string;
              message?: string;
              evaluation?: Record<string, any>;
            };
            if (evt.event === 'status' && evt.message) {
              onStatus?.(evt.message);
            } else if (evt.event === 'done' && evt.evaluation) {
              finalEval = mapEvaluationPayload(evt.evaluation, payload.transcript, payload.delivery);
            }
          } catch {
            // ignore malformed SSE frame
          }
        }
      }
    }

    return finalEval || evaluateRemoteAnswer(payload);
  } catch {
    return evaluateRemoteAnswer(payload);
  }
}

function formatRemoteDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

interface RemoteSessionSummary {
  session_id: string;
  role_title?: string;
  track?: string;
  company_name?: string;
  created_at?: string;
  answered?: number;
  total?: number;
  avg_score?: number;
}

interface RemoteEvaluation {
  question_id: number;
  question_text: string;
  transcript?: string;
  score?: number;
  dimensions?: Record<string, number>;
  feedback?: string;
  improved_answer?: string;
  coaching_message?: string;
  follow_up_question?: string;
  retry_required?: boolean;
  provider?: string;
  model?: string;
  latency_ms?: number;
  delivery?: DeliveryMetrics | null;
}

interface RemoteSessionDetail {
  session_id: string;
  role_title?: string;
  track?: string;
  company_name?: string;
  created_at?: string;
  questions?: QuestionItem[];
  evaluations?: RemoteEvaluation[];
}

export async function fetchRemoteSessions(): Promise<SessionRecord[]> {
  if (!getAuthToken()) return [];
  try {
    const res = await fetch(apiUrl('/api/v1/sessions'), {
      headers: authHeaders(),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { sessions?: RemoteSessionSummary[] };
    const rows = Array.isArray(data.sessions) ? data.sessions : [];
    return rows.map((row) => ({
      id: row.session_id,
      role: row.role_title || '',
      track: row.track || '',
      companyName: row.company_name || '',
      score: row.avg_score ?? 0,
      answered: row.answered ?? 0,
      total: row.total ?? 0,
      date: formatRemoteDate(row.created_at),
      questions: [],
      answers: [],
      provider: 'cloud',
    }));
  } catch {
    return [];
  }
}

const INTERVIEWER_CYCLE: Array<'maya' | 'jonas' | 'sophia'> = ['maya', 'jonas', 'sophia'];

function parseRemoteSessionDetail(data: RemoteSessionDetail): SessionRecord {
  const original = Array.isArray(data.questions) ? data.questions : [];
  const evals = Array.isArray(data.evaluations) ? data.evaluations : [];
  const usedTexts = new Set<string>();
  const questions: QuestionItem[] = [];
  const answers: EvaluationResult[] = [];

  for (const ev of evals) {
    const match = original.find((q) => !usedTexts.has(q.text) && q.text === ev.question_text);
    const q: QuestionItem =
      match ||
      {
        id: ev.question_id,
        text: ev.question_text,
        role: data.role_title || '',
        interviewerId: INTERVIEWER_CYCLE[questions.length % INTERVIEWER_CYCLE.length],
        type: 'behavioral',
        isFollowUp: true,
      };
    usedTexts.add(q.text);
    questions.push(q);
    answers.push({
      transcript: ev.transcript || '',
      score: ev.score ?? 0,
      dimensions: {
        clarity: Number(ev.dimensions?.clarity ?? 0),
        relevance: Number(ev.dimensions?.relevance ?? 0),
        structure: Number(ev.dimensions?.structure ?? 0),
        evidence: Number(ev.dimensions?.evidence ?? 0),
        conciseness: Number(ev.dimensions?.conciseness ?? 0),
      },
      feedback: ev.feedback || '',
      improvedAnswer: ev.improved_answer || '',
      coachingBreakdown: { whatToInclude: '', howToStructure: '', whyItWorks: '' },
      coachingMessage: ev.coaching_message || '',
      followUpQuestion: ev.follow_up_question || '',
      retryRequired: Boolean(ev.retry_required),
      provider: ev.provider || 'nvidia_nim',
      model: ev.model || '',
      latencyMs: Number(ev.latency_ms ?? 0),
      delivery: ev.delivery || undefined,
    });
  }

  const scored = answers.filter((a) => a.score > 0);
  const score = scored.length ? Math.round(scored.reduce((sum, a) => sum + a.score, 0) / scored.length) : 0;
  return {
    id: data.session_id,
    role: data.role_title || '',
    track: data.track || '',
    companyName: data.company_name || '',
    score,
    answered: answers.length,
    total: questions.length,
    date: formatRemoteDate(data.created_at),
    questions,
    answers,
    provider: answers[0]?.provider || 'cloud',
  };
}

export async function fetchRemoteSession(sessionId: string): Promise<SessionRecord | null> {
  if (!getAuthToken()) return null;
  try {
    const res = await fetch(apiUrl(`/api/v1/sessions/${encodeURIComponent(sessionId)}`), {
      headers: authHeaders(),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;
    return parseRemoteSessionDetail((await res.json()) as RemoteSessionDetail);
  } catch {
    return null;
  }
}

export async function fetchPublicSession(sessionId: string): Promise<SessionRecord | null> {
  try {
    const res = await fetch(apiUrl(`/api/v1/public/sessions/${encodeURIComponent(sessionId)}`), {
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;
    return parseRemoteSessionDetail((await res.json()) as RemoteSessionDetail);
  } catch {
    return null;
  }
}
