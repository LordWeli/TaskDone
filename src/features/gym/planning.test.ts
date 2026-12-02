import {
  closeStaleSessions,
  describeSets,
  editSet,
  finishSession,
  itemFor,
  knownAlternatives,
  logSet,
  nextOpen,
  openSession,
  planRows,
  prefillSet,
  recentSets,
  removeSet,
  setDone,
  startSession,
  suggestedWorkout,
  switchWorkout,
} from './planning';
import { exercise, s, session, workout } from './testData';

const A = workout('a', 'A', ['press', 'row']);
const B = workout('b', 'B', ['squat']);
const C = workout('c', 'C', ['plank']);
const press = exercise('press');
const row = exercise('row');
const squat = exercise('squat');
const plank = exercise('plank', { kind: 'time' });

describe('suggestedWorkout', () => {
  it('is the first workout with no history, and null with no workouts', () => {
    expect(suggestedWorkout([C, A, B], [])?.id).toBe('a');
    expect(suggestedWorkout([], [])).toBeNull();
  });

  it('is the next letter after the last finished session, wrapping around', () => {
    expect(suggestedWorkout([A, B, C], [session('1', 'a', 1)])?.id).toBe('b');
    expect(suggestedWorkout([A, B, C], [session('1', 'a', 1), session('2', 'c', 2)])?.id).toBe('a');
  });

  it('ignores open sessions and unknown workouts', () => {
    const open = session('2', 'b', 5, {}, { finishedAt: null });
    expect(suggestedWorkout([A, B, C], [session('1', 'a', 1), open])?.id).toBe('b');
    expect(suggestedWorkout([A, B], [session('1', 'gone', 1)])?.id).toBe('a');
  });
});

describe('session lifecycle', () => {
  const start = () => startSession(A, 1000, 'x', '2026-12-01');

  it('starts open with no entries and finds the open one', () => {
    const x = start();
    expect(x).toMatchObject({ finishedAt: null, entries: [], workoutId: 'a', day: '2026-12-01' });
    expect(openSession([session('1', 'a', 1), x])?.id).toBe('x');
    expect(openSession([session('1', 'a', 1)])).toBeNull();
  });

  it('logs sets per series and turns done at the target', () => {
    let x = logSet(start(), press, s(20, 8), 2, 2000);
    expect(x.entries[0]).toMatchObject({ exerciseId: 'press', exerciseName: 'Press', done: false });
    x = logSet(x, press, s(20, 7), 2, 3000);
    expect(x.entries[0]?.sets).toEqual([s(20, 8), s(20, 7)]);
    expect(x.entries[0]?.done).toBe(true);
    expect(x.updatedAt).toBe(3000);
  });

  it('allows more sets than the target and keeps done', () => {
    let x = logSet(start(), press, s(20, 8), 1, 2);
    x = logSet(x, press, s(20, 8), 1, 3);
    expect(x.entries[0]?.sets).toHaveLength(2);
    expect(x.entries[0]?.done).toBe(true);
  });

  it('stores seconds in reps and weight 0 for time exercises', () => {
    const x = logSet(start(), plank, s(15, 45), 3, 2);
    expect(x.entries[0]?.sets).toEqual([s(0, 45)]);
  });

  it('edits and removes a set, and toggles done by hand', () => {
    let x = logSet(logSet(start(), press, s(20, 8), 3, 2), press, s(20, 6), 3, 3);
    x = editSet(x, press, 1, s(22.5, 6), 4);
    expect(x.entries[0]?.sets).toEqual([s(20, 8), s(22.5, 6)]);
    x = removeSet(x, press, 0);
    expect(x.entries[0]?.sets).toEqual([s(22.5, 6)]);
    x = setDone(x, press, true);
    expect(x.entries[0]?.done).toBe(true);
    x = setDone(x, press, false);
    expect(x.entries[0]?.done).toBe(false);
  });

  it('switching workout keeps logged sets', () => {
    const x = switchWorkout(logSet(start(), press, s(20, 8), 3, 2), B);
    expect(x.workoutId).toBe('b');
    expect(x.entries[0]?.sets).toHaveLength(1);
  });

  it('finish keeps only logged entries; an empty session is discarded', () => {
    expect(finishSession(start(), 9)).toEqual({ kind: 'discarded' });
    let x = logSet(start(), press, s(20, 8), 3, 2);
    x = setDone(x, row, true);
    const result = finishSession(x, 9);
    expect(result.kind).toBe('finished');
    if (result.kind === 'finished') {
      expect(result.session.finishedAt).toBe(9);
      expect(result.session.entries.map((e) => e.exerciseId)).toEqual(['press']);
    }
  });

  it('only logging or editing a set moves updatedAt', () => {
    let x = logSet(start(), press, s(20, 8), 3, 500);
    x = setDone(x, press, true);
    x = removeSet(x, press, 0);
    expect(x.updatedAt).toBe(500);
    expect(editSet(logSet(x, press, s(1, 1), 3, 600), press, 0, s(2, 2), 700).updatedAt).toBe(700);
  });

  it('closes stale sessions from earlier days at their last change', () => {
    const stale = logSet(startSession(A, 100, 'old', '2026-11-30'), press, s(20, 8), 3, 500);
    const empty = startSession(A, 100, 'empty', '2026-11-30');
    const todays = startSession(A, 100, 'today', '2026-12-01');
    const { finish, discard } = closeStaleSessions([stale, empty, todays], '2026-12-01');
    expect(finish.map((x) => [x.id, x.finishedAt])).toEqual([['old', 500]]);
    expect(discard).toEqual(['empty']);
  });
});

describe('prefillSet', () => {
  const past = session('p', 'a', 1, { press: [s(20, 8), s(22.5, 6)] });
  const now = logSet(startSession(A, 10, 'n', '2026-12-01'), press, s(25, 5), 3, 11);

  it('uses the same set from the last session with the exercise', () => {
    expect(prefillSet([past, now], now, 'press', 1, 8)).toEqual(s(22.5, 6));
  });

  it('falls back to the previous set of this session, then 0 kg at the target', () => {
    // The past session had 2 sets; set 3 comes from set 2 of today.
    const two = logSet(now, press, s(27.5, 4), 3, 12);
    expect(prefillSet([past, two], two, 'press', 2, 8)).toEqual(s(27.5, 4));
    expect(prefillSet([now], now, 'row', 0, 12)).toEqual(s(0, 12));
  });

  it('prefers the most recent past session', () => {
    const older = session('o', 'a', 0, { press: [s(10, 10)] });
    expect(prefillSet([older, past, now], now, 'press', 0, 8)).toEqual(s(20, 8));
  });
});

describe('planRows and nextOpen', () => {
  it('lists the workout in order, then exercises logged from another workout', () => {
    let x = startSession(A, 1, 'x', '2026-12-01');
    x = logSet(x, squat, s(60, 5), 1, 2);
    const rows = planRows(x, A, [press, row, squat], 'row');
    expect(rows.map((r) => [r.exercise.id, r.state])).toEqual([
      ['press', 'open'],
      ['row', 'current'],
      ['squat', 'done'],
    ]);
    expect(nextOpen(rows, 'row')?.exercise.id).toBe('press');
    expect(nextOpen(rows)?.exercise.id).toBe('press');
  });

  it('skips archived exercises with no sets', () => {
    const x = startSession(A, 1, 'x', '2026-12-01');
    const rows = planRows(x, A, [press, { ...row, archived: true }], undefined);
    expect(rows.map((r) => r.exercise.id)).toEqual(['press']);
  });
});

describe('helpers', () => {
  it('itemFor prefers the current workout, then any, then defaults', () => {
    expect(itemFor([A, B], squat, 'a')).toMatchObject({ sets: 3, target: 8 });
    expect(itemFor([A], plank, 'a')).toMatchObject({ sets: 3, target: 45 });
  });

  it('describeSets compresses one weight', () => {
    expect(describeSets([s(20, 8), s(20, 8), s(20, 7)], 'weight')).toBe('20 × 8, 8, 7');
    expect(describeSets([s(20, 8), s(22.5, 6)], 'weight')).toBe('20 × 8, 22.5 × 6');
    expect(describeSets([s(0, 45)], 'time')).toBe('45 s');
  });

  it('recentSets returns the latest N sessions, oldest first', () => {
    const list = [1, 2, 3].map((n) => session(String(n), 'a', n, { press: [s(n * 10, 5)] }));
    expect(recentSets(list, 'press', 2)).toEqual([[s(20, 5)], [s(30, 5)]]);
    expect(recentSets(list, 'press', 5, '3')).toHaveLength(2);
  });
});

describe('knownAlternatives', () => {
  it('lists other active exercises of the same muscle group', () => {
    const chest = exercise('machine', { name: 'Machine press', muscleGroup: 'Chest' });
    const list = [
      chest,
      exercise('bench', { name: 'Bench press', muscleGroup: ' chest ' }),
      exercise('old', { name: 'Old fly', muscleGroup: 'Chest', archived: true }),
      exercise('squat2', { name: 'Squat', muscleGroup: 'Legs' }),
    ];
    expect(knownAlternatives(list, chest)).toEqual(['Bench press']);
  });

  it('is empty without a muscle group', () => {
    const bare = exercise('bare', { muscleGroup: '' });
    expect(knownAlternatives([bare, exercise('x', { muscleGroup: '' })], bare)).toEqual([]);
  });
});
