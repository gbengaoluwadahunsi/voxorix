import type { SessionRecord } from './models';

const KEY = 'voxorix_sessions_v1';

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
