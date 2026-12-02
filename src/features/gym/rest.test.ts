import {
  adjustRest,
  formatClock,
  loadRest,
  restExpired,
  restProgress,
  saveRest,
  secondsLeft,
  startRest,
} from './rest';
import { formatRest } from './model';

const T = 1_000_000;

function started(seconds: number) {
  const rest = startRest('s', 'Press', seconds, T);
  if (!rest) throw new Error('expected a rest');
  return rest;
}

describe('rest timer', () => {
  it('starts only with a positive rest', () => {
    expect(startRest('s', 'Press', 0, T)).toBeNull();
    expect(startRest('s', 'Press', 90, T)).toEqual({
      sessionId: 's',
      exerciseName: 'Press',
      startedAt: T,
      endsAt: T + 90_000,
    });
  });

  it('counts whole seconds down, rounding up, and tracks progress', () => {
    const rest = started(90);
    expect(secondsLeft(rest, T)).toBe(90);
    expect(secondsLeft(rest, T + 500)).toBe(90);
    expect(secondsLeft(rest, T + 89_001)).toBe(1);
    expect(secondsLeft(rest, T + 95_000)).toBe(0);
    expect(restProgress(rest, T + 45_000)).toBe(0.5);
    expect(restProgress(rest, T + 200_000)).toBe(1);
  });

  it('adds and removes time, never ending before now', () => {
    const rest = started(60);
    expect(adjustRest(rest, 15, T).endsAt).toBe(T + 75_000);
    expect(adjustRest(rest, -15, T).endsAt).toBe(T + 45_000);
    expect(adjustRest(rest, -15, T + 50_000).endsAt).toBe(T + 50_000);
  });

  it('adding time after the end counts from now with a fresh bar', () => {
    const rest = started(60);
    const later = T + 65_000;
    const more = adjustRest(rest, 15, later);
    expect(more.endsAt).toBe(later + 15_000);
    expect(more.startedAt).toBe(later);
  });

  it('expires a while after "Rest over"', () => {
    const rest = started(60);
    expect(restExpired(rest, T + 60_000)).toBe(false);
    expect(restExpired(rest, T + 70_000)).toBe(true);
  });

  it('survives a reload for the same workout only', () => {
    const rest = started(60);
    saveRest(rest);
    expect(loadRest('s', T + 1000)).toEqual(rest);
    expect(loadRest('other', T + 1000)).toBeNull();
    expect(loadRest('s', T + 120_000)).toBeNull();
    saveRest(null);
    expect(loadRest('s', T)).toBeNull();
  });

  it('formats the clock and the setting', () => {
    expect(formatClock(90)).toBe('1:30');
    expect(formatClock(5)).toBe('0:05');
    expect(formatRest(0)).toBe('Off');
    expect(formatRest(90)).toBe('90 s');
    expect(formatRest(120)).toBe('2 min');
    expect(formatRest(150)).toBe('2:30 min');
  });
});
