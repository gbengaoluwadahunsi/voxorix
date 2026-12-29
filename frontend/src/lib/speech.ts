export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function stopSpeaking() {
  if (isSpeechSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

export function speakText(
  text: string,
  interviewerId: string,
  callbacks: { onStart?: () => void; onEnd?: () => void } = {}
) {
  stopSpeaking();
  if (!text || !isSpeechSupported()) {
    callbacks.onEnd?.();
    return;
  }
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    u.rate = interviewerId === 'jonas' ? 0.98 : 1.02;
    u.pitch = interviewerId === 'jonas' ? 0.9 : 1.06;
    const voices = window.speechSynthesis.getVoices() || [];
    const wantMale = interviewerId === 'jonas';
    const match = voices.find((v) =>
      wantMale
        ? /david|mark|guy|george|daniel|alex|brian|andrew/i.test(v.name)
        : /aria|ava|jenny|zira|samantha|victoria|emma|olivia|google us english/i.test(v.name)
    );
    if (match) u.voice = match;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      callbacks.onEnd?.();
    };
    u.onstart = () => callbacks.onStart?.();
    u.onend = finish;
    u.onerror = finish;
    window.speechSynthesis.speak(u);
    setTimeout(finish, Math.max(4000, Math.min(18000, text.length * 85)));
  } catch {
    callbacks.onEnd?.();
  }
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
