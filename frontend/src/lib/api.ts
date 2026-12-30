const API_BASE = ((import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_BASE_URL || '').replace(/\/+$/, '');

function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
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

export async function fetchGatewayHealth(): Promise<GatewayHealth> {
  try {
    const res = await fetch(apiUrl('/healthz'), { signal: AbortSignal.timeout(2500) });
    if (!res.ok) throw new Error('offline');
    const data = await res.json();
    const up = data.upstream || {};
    const nim = up.nvidia_nim || {};
    const pipe = up.pipeline || {};
    return {
      online: data.status === 'ok',
      gatewayService: data.service || 'voxorix-gateway-go',
      inferenceOnline: Boolean(data.upstream_ok),
      inferenceMode: nim.mode || 'hybrid_fallback',
      activeModel: nim.model || 'voxorix-star-rubric-v1',
      rivaConfigured: Boolean(pipe.asr?.configured),
      a2fConfigured: Boolean(pipe.avatar?.configured),
      uptimeSec: data.uptime_sec || 0,
      totalRequests: data.stats?.total_requests || 0,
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

export interface DeliveryMetrics {
  word_count: number;
  duration_sec: number;
  wpm: number;
  filler_count: number;
  fillers: Record<string, number>;
  longest_pause_sec: number;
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
}) {
  try {
    const res = await fetch(apiUrl('/api/v1/sessions'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(14000),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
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
        signal: AbortSignal.timeout(5500),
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

export async function transcribeAudioBlob(
  blob: Blob,
  language = 'en'
): Promise<{ text: string; provider: string; delivery?: DeliveryMetrics } | null> {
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
    const data = await res.json();
    if (!data.text || data.provider === 'unavailable') return null;
    return {
      text: data.text,
      provider: data.provider || 'telegram_tinyasr',
      delivery: data.delivery,
    };
  } catch {
    return null;
  }
}

export async function evaluateRemoteAnswer(payload: {
  session_id: string;
  question_id: number;
  question_text: string;
  transcript: string;
  role_title: string;
  track: string;
  company_name: string;
}) {
  try {
    const res = await fetch(apiUrl('/api/v1/evaluate'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(25000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return {
      transcript: data.transcript || payload.transcript,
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
    };
  } catch {
    return null;
  }
}
