import { formatClock, loadRest, restElapsed, restExpired, saveRest, type Rest } from './rest';

const T = 1_000_000;
const rest: Rest = { sessionId: 's', exerciseName: 'Press', startedAt: T };

describe('rest stopwatch', () => {
  it('counts whole seconds up from the set', () => {
    expect(restElapsed(rest, T)).toBe(0);
    expect(restElapsed(rest, T + 999)).toBe(0);
    expect(restElapsed(rest, T + 65_000)).toBe(65);
    expect(restElapsed(rest, T - 5_000)).toBe(0);
  });

  it('expires after half an hour', () => {
    expect(restExpired(rest, T + 29 * 60_000)).toBe(false);
    expect(restExpired(rest, T + 30 * 60_000)).toBe(true);
  });

  it('survives a reload for the same workout only', () => {
    saveRest(rest);
    expect(loadRest('s', T + 1000)).toEqual(rest);
    expect(loadRest('other', T + 1000)).toBeNull();
    expect(loadRest('s', T + 31 * 60_000)).toBeNull();
    saveRest(null);
    expect(loadRest('s', T)).toBeNull();
  });

  it('formats the clock', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(65)).toBe('1:05');
    expect(formatClock(600)).toBe('10:00');
  });
});
