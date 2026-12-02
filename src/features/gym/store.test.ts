import { createLocalGymStore } from './localStore';
import { exerciseFromDoc, sessionFromDoc, workoutFromDoc } from './mapping';
import { moveItem, nextFreeLetter, validateExercise, validateLink, youTubeId } from './model';
import { applyGymMutation, emptyGymSnapshot } from './store';
import { exercise, s, session, workout } from './testData';

describe('model validation', () => {
  const draft = {
    name: '  Press ',
    muscleGroup: '',
    kind: 'weight' as const,
    notes: '',
    videoLinks: [],
    restSeconds: 90,
  };

  it('trims and accepts a valid draft', () => {
    const { value, errors } = validateExercise(draft);
    expect(errors).toEqual({});
    expect(value.name).toBe('Press');
  });

  it('requires a name and http(s) links; labels default to the host', () => {
    const { errors } = validateExercise({
      ...draft,
      name: ' ',
      videoLinks: [{ label: '', url: 'ftp://x' }],
    });
    expect(errors.name).toBeDefined();
    expect(errors.links?.[0]).toBeDefined();
    const url = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
    expect(validateLink({ label: '', url })).toEqual({ value: { label: 'youtube.com', url } });
    expect(validateLink({ label: 'x', url: 'javascript:alert(1)' })).toHaveProperty('error');
    expect(validateLink({ label: 'x', url: 'https://vimeo.com/123' })).toHaveProperty('error');
  });

  it('reads the video id from YouTube links only', () => {
    const id = 'dQw4w9WgXcQ';
    for (const url of [
      `https://www.youtube.com/watch?v=${id}&t=30s`,
      `https://m.youtube.com/watch?v=${id}`,
      `https://youtu.be/${id}?si=abc`,
      `https://youtube.com/shorts/${id}`,
      `https://www.youtube.com/embed/${id}`,
      `https://www.youtube.com/live/${id}`,
    ])
      expect(youTubeId(url)).toBe(id);
    expect(youTubeId('https://www.youtube.com/watch?v=short')).toBeNull();
    expect(youTubeId(`https://evil.com/watch?v=${id}`)).toBeNull();
    expect(youTubeId(`https://youtube.com.evil.com/watch?v=${id}`)).toBeNull();
    expect(youTubeId('https://www.youtube.com/@channel')).toBeNull();
    expect(youTubeId('not a url')).toBeNull();
  });

  it('picks the next free letter and moves items', () => {
    expect(nextFreeLetter([workout('a', 'A', []), workout('c', 'C', [])])).toBe('B');
    expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(moveItem(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
  });
});

describe('mapping is defensive', () => {
  it('gives exercises saved before the rest timer the default rest', () => {
    expect(exerciseFromDoc('x', { name: 'Row', createdAt: 1 })?.restSeconds).toBe(90);
    expect(exerciseFromDoc('x', { name: 'Row', createdAt: 1, restSeconds: 45 })?.restSeconds).toBe(
      45,
    );
    expect(
      exerciseFromDoc('x', { name: 'Row', createdAt: 1, restSeconds: 9999 })?.restSeconds,
    ).toBe(600);
  });

  it('skips malformed documents and drops bad nested values', () => {
    expect(exerciseFromDoc('x', { name: '', createdAt: 1 })).toBeNull();
    expect(
      exerciseFromDoc('x', {
        name: 'Row',
        createdAt: 1,
        kind: 'weird',
        videoLinks: [
          { label: 'ok', url: 'https://a.b' },
          { label: 'bad', url: 'javascript:x' },
        ],
      }),
    ).toMatchObject({ kind: 'weight', videoLinks: [{ label: 'ok', url: 'https://a.b' }] });
    expect(workoutFromDoc('w', { name: 'A', letter: 'AA' })).toBeNull();
    expect(
      workoutFromDoc('w', {
        name: 'A',
        letter: 'A',
        items: [{ exerciseId: 'p', sets: 99, target: 8 }],
      })?.items,
    ).toEqual([]);
    expect(
      sessionFromDoc('s', {
        workoutId: 'a',
        workoutName: 'A',
        day: 'nope',
        startedAt: 1,
        finishedAt: null,
      }),
    ).toBeNull();
  });
});

describe('stores', () => {
  it('applies a mutation atomically across collections', () => {
    const base = { ...emptyGymSnapshot(), workouts: [workout('a', 'A', [])] };
    const next = applyGymMutation(base, {
      exercises: [exercise('press')],
      sessions: [session('1', 'a', 1)],
      removeWorkouts: ['a'],
    });
    expect(next.exercises).toHaveLength(1);
    expect(next.sessions).toHaveLength(1);
    expect(next.workouts).toHaveLength(0);
  });

  it('local store round-trips through storage and notifies', async () => {
    const a = createLocalGymStore(localStorage);
    const listener = vi.fn();
    a.subscribe(listener);
    await a.commit({
      exercises: [exercise('press')],
      workouts: [workout('a', 'A', ['press'])],
      sessions: [session('1', 'a', 1, { press: [s(20, 8)] })],
    });
    expect(listener).toHaveBeenCalledTimes(1);
    const b = createLocalGymStore(localStorage).getSnapshot();
    expect(b.exercises[0]?.name).toBe('Press');
    expect(b.workouts[0]?.items).toEqual([{ exerciseId: 'press', sets: 3, target: 8 }]);
    expect(b.sessions[0]?.entries[0]?.sets).toEqual([s(20, 8)]);
  });
});
