import type { SessionRecord } from '../lib/models';

const KEY = 'voxorix_sessions_v1';
const WEEKLY_KEY = 'voxorix_weekly_starts_v1';
export const FREE_WEEKLY_LIMIT = 2;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export function loadSessions(): SessionRecord[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as SessionRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveSession(record: SessionRecord): SessionRecord[] {
  const existing = loadSessions().filter((s) => s.id !== record.id);
  const next = [record, ...existing].slice(0, 25);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // ignore quota
  }
  return next;
}

export function getWeeklySessionUsage(): { used: number; limit: number; remaining: number } {
  const cutoff = Date.now() - WEEK_MS;
  try {
    const raw = localStorage.getItem(WEEKLY_KEY);
    const stamps = raw ? (JSON.parse(raw) as number[]).filter((t) => Number.isFinite(t) && t > cutoff) : [];
    return {
      used: stamps.length,
      limit: FREE_WEEKLY_LIMIT,
      remaining: Math.max(0, FREE_WEEKLY_LIMIT - stamps.length),
    };
  } catch {
    return { used: 0, limit: FREE_WEEKLY_LIMIT, remaining: FREE_WEEKLY_LIMIT };
  }
}

export function recordWeeklySessionStart(): number {
  const cutoff = Date.now() - WEEK_MS;
  try {
    const raw = localStorage.getItem(WEEKLY_KEY);
    const stamps = raw ? (JSON.parse(raw) as number[]).filter((t) => Number.isFinite(t) && t > cutoff) : [];
    stamps.push(Date.now());
    localStorage.setItem(WEEKLY_KEY, JSON.stringify(stamps));
    return stamps.length;
  } catch {
    return 1;
  }
}
