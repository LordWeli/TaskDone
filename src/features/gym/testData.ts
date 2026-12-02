import type { Exercise, Session, SetLog, Workout } from './model';

/** Small builders for GymWork tests. */

export function exercise(id: string, over: Partial<Exercise> = {}): Exercise {
  return {
    id,
    name: id[0]?.toUpperCase() + id.slice(1),
    muscleGroup: '',
    kind: 'weight',
    videoLinks: [],
    notes: '',
    restSeconds: 90,
    archived: false,
    createdAt: 1,
    ...over,
  };
}

export function workout(
  id: string,
  letter: string,
  exerciseIds: string[],
  over: Partial<Workout> = {},
): Workout {
  return {
    id,
    name: `Workout ${letter}`,
    letter,
    order: letter.charCodeAt(0),
    items: exerciseIds.map((exerciseId) => ({ exerciseId, sets: 3, target: 8 })),
    createdAt: 1,
    ...over,
  };
}

export function session(
  id: string,
  workoutId: string,
  startedAt: number,
  entries: Record<string, SetLog[]> = {},
  over: Partial<Session> = {},
): Session {
  return {
    id,
    workoutId,
    workoutName: `Workout ${workoutId}`,
    day: '2026-11-20',
    startedAt,
    finishedAt: startedAt + 3_600_000,
    updatedAt: startedAt + 3_000_000,
    entries: Object.entries(entries).map(([exerciseId, sets]) => ({
      exerciseId,
      exerciseName: exerciseId,
      kind: 'weight',
      done: true,
      sets,
    })),
    ...over,
  };
}

export const s = (weight: number, reps: number): SetLog => ({ weight, reps });
