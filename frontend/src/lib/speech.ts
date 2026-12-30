import { fetchTtsAudio } from './api';

export interface SpeechSnapshot {
  speaking: boolean;
  text: string;
  rate: number;
  startedAt: number;
  boundaryAt: number;
  boundaryChar: number | null;
}

type SpeechListener = (snapshot: SpeechSnapshot) => void;

const listeners = new Set<SpeechListener>();
let snapshot: SpeechSnapshot = {
  speaking: false,
  text: '',
  rate: 1,
  startedAt: 0,
  boundaryAt: 0,
  boundaryChar: null,
};

function emitSpeech(next: Partial<SpeechSnapshot>) {
  snapshot = { ...snapshot, ...next };
  listeners.forEach((fn) => fn(snapshot));
}

export function getSpeechSnapshot(): SpeechSnapshot {
  return snapshot;
}

export function subscribeSpeech(listener: SpeechListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

let activeAudio: HTMLAudioElement | null = null;
let activeAudioUrl: string | null = null;
let activeToken = 0;

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function stopSpeaking() {
  activeToken += 1;
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudio = null;
  }
  if (activeAudioUrl) {
    try {
      URL.revokeObjectURL(activeAudioUrl);
    } catch {
      // ignore
    }
    activeAudioUrl = null;
  }
  if (isSpeechSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
  if (snapshot.speaking) {
    emitSpeech({ speaking: false, boundaryAt: 0, boundaryChar: null });
  }
}

function speakWithBrowserFallback(
  text: string,
  interviewerId: string,
  token: number,
  callbacks: { onStart?: () => void; onEnd?: () => void }
) {
  if (token !== activeToken || !isSpeechSupported()) {
    callbacks.onEnd?.();
    return;
  }
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    const wantMale = interviewerId === 'jonas';
    const rate = wantMale ? 0.98 : 1.01;
    u.rate = rate;
    u.pitch = wantMale ? 0.92 : 1.08;

    const voices = window.speechSynthesis.getVoices() || [];
    const match = voices.find((v) =>
      wantMale
        ? /david|mark|guy|george|daniel|alex|brian|andrew|ryan/i.test(v.name)
        : /aria|ava|jenny|zira|sonia|samantha|victoria|emma|olivia|hazel|libby|google us english/i.test(v.name)
    );
    if (match) u.voice = match;

    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      emitSpeech({ speaking: false, boundaryAt: 0, boundaryChar: null });
      callbacks.onEnd?.();
    };
    u.onstart = () => {
      emitSpeech({ speaking: true, text, rate, startedAt: performance.now(), boundaryAt: 0, boundaryChar: null });
      callbacks.onStart?.();
    };
    u.onboundary = (e) => {
      emitSpeech({ boundaryAt: performance.now(), boundaryChar: e.charIndex });
    };
    u.onend = finish;
    u.onerror = finish;
    window.speechSynthesis.speak(u);
    setTimeout(finish, Math.max(4000, Math.min(18000, text.length * 85)));
  } catch {
    emitSpeech({ speaking: false, boundaryAt: 0, boundaryChar: null });
    callbacks.onEnd?.();
  }
}

export async function speakText(
  text: string,
  interviewerId: string,
  callbacks: { onStart?: () => void; onEnd?: () => void } = {}
) {
  stopSpeaking();
  const token = activeToken;
  if (!text) {
    callbacks.onEnd?.();
    return;
  }

  // 1. Try natural neural voice from backend (gender-matched: Maya/Sophia female, Jonas male)
  const audioUrl = await fetchTtsAudio(text, interviewerId);
  if (token !== activeToken) {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    return;
  }

  if (audioUrl) {
    try {
      const audio = new Audio(audioUrl);
      activeAudio = audio;
      activeAudioUrl = audioUrl;

      let finished = false;
      const cleanup = () => {
        if (finished) return;
        finished = true;
        if (activeAudioUrl === audioUrl) {
          URL.revokeObjectURL(audioUrl);
          activeAudioUrl = null;
        }
        if (activeAudio === audio) {
          activeAudio = null;
        }
        emitSpeech({ speaking: false, boundaryAt: 0, boundaryChar: null });
        callbacks.onEnd?.();
      };

      audio.onplay = () => {
        if (token === activeToken) {
          emitSpeech({ speaking: true, text, rate: 1, startedAt: performance.now(), boundaryAt: 0, boundaryChar: null });
          callbacks.onStart?.();
        }
      };
      audio.onended = cleanup;
      audio.onerror = () => {
        cleanup();
        speakWithBrowserFallback(text, interviewerId, token, callbacks);
      };

      await audio.play();
      return;
    } catch {
      URL.revokeObjectURL(audioUrl);
      activeAudioUrl = null;
      activeAudio = null;
    }
  }

  // 2. Graceful fallback to browser speechSynthesis
  speakWithBrowserFallback(text, interviewerId, token, callbacks);
}

export interface RecognizerHandle {
  start: () => void;
  stop: () => void;
}

export function createRecognizer(callbacks: {
  onTranscript: (text: string) => void;
  onError?: (err: string) => void;
  onEnd?: (finalText: string) => void;
}): RecognizerHandle | null {
  const w = window as unknown as Record<string, new () => Record<string, unknown>>;
  const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!SR) return null;
  const rec = new SR() as unknown as {
    lang: string;
    continuous: boolean;
    interimResults: boolean;
    onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
    onerror: ((e: { error?: string }) => void) | null;
    onend: (() => void) | null;
    start: () => void;
    stop: () => void;
  };
  rec.lang = 'en-US';
  rec.continuous = true;
  rec.interimResults = true;
  let finalBuf = '';

  rec.onresult = (event) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const chunk = event.results[i][0]?.transcript || '';
      if (event.results[i].isFinal) finalBuf += `${chunk} `;
      else interim += chunk;
    }
    callbacks.onTranscript(`${finalBuf}${interim}`.trim());
  };
  rec.onerror = (e) => callbacks.onError?.(e.error || 'mic-error');
  rec.onend = () => callbacks.onEnd?.(finalBuf.trim());

  return {
    start: () => {
      try {
        rec.start();
      } catch {
        // ignore
      }
    },
    stop: () => {
      try {
        rec.stop();
      } catch {
        // ignore
      }
    },
  };
}
