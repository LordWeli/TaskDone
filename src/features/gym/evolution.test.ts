import {
  entryMetric,
  evolutionRows,
  formatGain,
  formatMetric,
  history,
  summarize,
} from './evolution';
import type { SessionEntry } from './model';
import { exercise, s, session, workout } from './testData';

const entry = (sets: SessionEntry['sets']): SessionEntry => ({
  exerciseId: 'press',
  exerciseName: 'Press',
  kind: 'weight',
  done: true,
  sets,
});

describe('entryMetric', () => {
  it('top weight ignores sets with zero reps', () => {
    expect(entryMetric(entry([s(20, 8), s(30, 0), s(25, 3)]), 'top')).toBe(25);
    expect(entryMetric(entry([s(30, 0)]), 'top')).toBeNull();
  });

  it('volume sums weight × reps', () => {
    expect(entryMetric(entry([s(20, 8), s(25, 4)]), 'volume')).toBe(260);
  });

  it('estimated 1RM uses Epley on the best set', () => {
    expect(entryMetric(entry([s(100, 5), s(90, 10)]), 'e1rm')).toBe(120);
  });

  it('time takes the longest set', () => {
    expect(entryMetric(entry([s(0, 30), s(0, 45)]), 'time')).toBe(45);
  });

  it('is null with no sets', () => {
    expect(entryMetric(entry([]), 'volume')).toBeNull();
  });
});

describe('history and summary', () => {
  const sessions = [
    session('2', 'a', 200, { press: [s(15, 8)] }),
    session('1', 'a', 100, { press: [s(12.5, 8)] }),
    session('3', 'a', 300, { press: [s(20, 8)] }),
    session('4', 'a', 400, { press: [s(17.5, 8)] }),
    session('open', 'a', 500, { press: [s(50, 8)] }, { finishedAt: null }),
  ];

  it('uses finished sessions only, oldest first', () => {
    expect(history(sessions, 'press', 'top').map((p) => p.value)).toEqual([12.5, 15, 20, 17.5]);
  });

  it('summarizes start, now, gain and the first PR', () => {
    expect(summarize(history(sessions, 'press', 'top'))).toEqual({
      start: 12.5,
      now: 17.5,
      gain: 5,
      pr: 20,
      prIndex: 2,
    });
    expect(summarize([])).toBeNull();
  });
});

describe('evolutionRows', () => {
  const press = exercise('press');
  const row = exercise('row');
  const old = exercise('old', { archived: true });
  const gone = exercise('gone', { archived: true });
  const A = workout('a', 'A', ['row', 'press']);
  const sessions = [session('1', 'a', 1, { press: [s(20, 8)], old: [s(10, 8)] })];

  it('"all" lists active exercises plus archived ones with history', () => {
    const rows = evolutionRows([press, row, old, gone], [A], sessions, 'all');
    expect(rows.map((r) => r.exercise.id)).toEqual(['old', 'press', 'row']);
    expect(rows.find((r) => r.exercise.id === 'row')?.summary).toBeNull();
  });

  it('a workout filter keeps that workout order', () => {
    expect(evolutionRows([press, row], [A], sessions, 'a').map((r) => r.exercise.id)).toEqual([
      'row',
      'press',
    ]);
  });
});

it('formats values and gains', () => {
  expect(formatMetric(1240, 'volume')).toBe('1,240 kg');
  expect(formatMetric(45, 'time')).toBe('45 s');
  expect(formatGain(7.5, 'top')).toBe('+7.5');
  expect(formatGain(-2.5, 'top')).toBe('−2.5');
  expect(formatGain(15, 'time')).toBe('+15 s');
});
