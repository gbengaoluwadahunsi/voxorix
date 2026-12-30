export interface WordTiming {
  word: string;
  start: number;
  end: number;
}

export interface FillerCount {
  word: string;
  count: number;
}

export interface DeliveryMetrics {
  wordCount: number;
  durationSec: number | null;
  wpm: number | null;
  pace: 'Slow' | 'On pace' | 'Fast' | null;
  fillerCount: number;
  fillerBreakdown: FillerCount[];
  pauseCount: number | null;
  longestPauseSec: number | null;
}

const PAUSE_THRESHOLD_SEC = 0.65;

const FILLER_PATTERNS: Array<{ label: string; pattern: RegExp }> = [
  { label: 'um', pattern: /\bum+\b/g },
  { label: 'uh', pattern: /\buh+\b/g },
  { label: 'er', pattern: /\berm?\b/g },
  { label: 'like', pattern: /\blike\b/g },
  { label: 'you know', pattern: /\byou know\b/g },
  { label: 'actually', pattern: /\bactually\b/g },
  { label: 'basically', pattern: /\bbasically\b/g },
  { label: 'literally', pattern: /\bliterally\b/g },
  { label: 'sort of', pattern: /\bsort of\b/g },
  { label: 'kind of', pattern: /\bkind of\b/g },
];

function cleanWords(words: WordTiming[]): WordTiming[] {
  return (words || [])
    .filter((w) => w && typeof w.word === 'string' && w.word.trim().length > 0)
    .map((w) => ({
      word: w.word.trim(),
      start: Number.isFinite(w.start) ? Math.max(0, w.start) : 0,
      end: Number.isFinite(w.end) ? Math.max(0, w.end) : 0,
    }))
    .filter((w) => w.end >= w.start)
    .sort((a, b) => a.start - b.start);
}

export function analyzeDelivery(
  transcript: string,
  words: WordTiming[] = [],
  recordingDurationSec?: number | null
): DeliveryMetrics {
  const clean = cleanWords(words);
  const text = (transcript || '').trim();
  const wordCount = clean.length || (text ? text.split(/\s+/).filter(Boolean).length : 0);

  let durationSec: number | null =
    recordingDurationSec && Number.isFinite(recordingDurationSec) && recordingDurationSec > 0
      ? recordingDurationSec
      : null;

  let pauseCount: number | null = null;
  let longestPauseSec: number | null = null;

  if (clean.length >= 2) {
    const span = clean[clean.length - 1].end - clean[0].start;
    if (span > 0.2) {
      durationSec = span;
    }
    const gaps: number[] = [];
    for (let i = 1; i < clean.length; i++) {
      const gap = clean[i].start - clean[i - 1].end;
      if (gap >= PAUSE_THRESHOLD_SEC) gaps.push(gap);
    }
    pauseCount = gaps.length;
    longestPauseSec = gaps.length ? Math.round(Math.max(...gaps) * 10) / 10 : 0;
  }

  let wpm: number | null = null;
  let pace: DeliveryMetrics['pace'] = null;
  if (wordCount > 0 && durationSec && durationSec >= 1.5) {
    const raw = wordCount / (durationSec / 60);
    if (raw >= 40 && raw <= 320) {
      wpm = Math.round(raw);
      pace = wpm < 110 ? 'Slow' : wpm > 165 ? 'Fast' : 'On pace';
    }
  }

  const breakdown: FillerCount[] = [];
  let fillerCount = 0;
  const lower = text.toLowerCase();
  for (const { label, pattern } of FILLER_PATTERNS) {
    const matches = lower.match(pattern);
    if (matches && matches.length) {
      breakdown.push({ word: label, count: matches.length });
      fillerCount += matches.length;
    }
  }
  breakdown.sort((a, b) => b.count - a.count);

  return {
    wordCount,
    durationSec: durationSec ? Math.round(durationSec * 10) / 10 : null,
    wpm,
    pace,
    fillerCount,
    fillerBreakdown: breakdown,
    pauseCount,
    longestPauseSec,
  };
}
