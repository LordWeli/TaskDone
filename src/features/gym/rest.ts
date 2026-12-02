import { GYM } from '../../config/gym';

/** A running rest. Times are epoch ms so the countdown survives reloads and app switches. */
export interface Rest {
  sessionId: string;
  exerciseName: string;
  startedAt: number;
  endsAt: number;
}

export function startRest(
  sessionId: string,
  exerciseName: string,
  seconds: number,
  now: number,
): Rest | null {
  if (seconds <= 0) return null;
  return { sessionId, exerciseName, startedAt: now, endsAt: now + seconds * 1000 };
}

/**
 * Moves the end by `seconds` (negative shortens), never before now. Adding time
 * after the rest ended counts from now.
 */
export function adjustRest(rest: Rest, seconds: number, now: number): Rest {
  const base = seconds > 0 ? Math.max(rest.endsAt, now) : rest.endsAt;
  const endsAt = Math.max(now, base + seconds * 1000);
  // A rest restarted after it ended gets a fresh progress bar.
  return { ...rest, startedAt: rest.endsAt <= now ? now : rest.startedAt, endsAt };
}

/** Whole seconds left, rounded up so "0:01" shows until the last moment. */
export function secondsLeft(rest: Rest, now: number): number {
  return Math.max(0, Math.ceil((rest.endsAt - now) / 1000));
}

/** Share of the rest already done, 0 to 1. */
export function restProgress(rest: Rest, now: number): number {
  const total = rest.endsAt - rest.startedAt;
  return total <= 0 ? 1 : Math.min(1, Math.max(0, (now - rest.startedAt) / total));
}

/** Gone once "Rest over" has been shown long enough. */
export function restExpired(rest: Rest, now: number): boolean {
  return now >= rest.endsAt + GYM.rest.doneVisibleMs;
}

/** "1:30". */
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
      typeof r.startedAt === 'number' &&
      typeof r.endsAt === 'number';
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
    // Private mode or full storage: the timer still runs, it just does not survive a reload.
  }
}
