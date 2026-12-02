import { GYM } from '../../config/gym';

/**
 * Rest stopwatch: counts up from the last logged set. `startedAt` is epoch ms,
 * so it survives reloads and the app going to the background.
 */
export interface Rest {
  sessionId: string;
  exerciseName: string;
  startedAt: number;
}

/** Whole seconds since the set. */
export function restElapsed(rest: Rest, now: number): number {
  return Math.max(0, Math.floor((now - rest.startedAt) / 1000));
}

/** A stopwatch left running this long belongs to a forgotten workout. */
export function restExpired(rest: Rest, now: number): boolean {
  return now - rest.startedAt >= GYM.restMaxMs;
}

/** "1:05". */
export function formatClock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  return `${m}:${String(seconds % 60).padStart(2, '0')}`;
}

const KEY = 'taskdone.gym.rest';

export function loadRest(sessionId: string, now: number): Rest | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const r = JSON.parse(raw) as Partial<Rest>;
    const valid =
      r.sessionId === sessionId &&
      typeof r.exerciseName === 'string' &&
      typeof r.startedAt === 'number';
    if (!valid) return null;
    const rest = r as Rest;
    return restExpired(rest, now) ? null : rest;
  } catch {
    return null;
  }
}

export function saveRest(rest: Rest | null): void {
  try {
    if (rest) localStorage.setItem(KEY, JSON.stringify(rest));
    else localStorage.removeItem(KEY);
  } catch {
    // Private mode or full storage: the stopwatch still runs, it just does not survive a reload.
  }
}
