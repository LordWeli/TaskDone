import type { Exercise, Session, Workout } from './model';

export interface GymSnapshot {
  exercises: readonly Exercise[];
  workouts: readonly Workout[];
  sessions: readonly Session[];
  /** False until every collection has been read once (from cache or server). */
  loaded: boolean;
}

/** One atomic change across the three collections. Exercises are archived, never removed. */
export interface GymMutation {
  exercises?: readonly Exercise[];
  workouts?: readonly Workout[];
  sessions?: readonly Session[];
  removeWorkouts?: readonly string[];
  removeSessions?: readonly string[];
}

/**
 * Storage boundary for GymWork. Same contract as the TaskStore (optimistic,
 * atomic, synchronous notify) but a separate store: Tasks stays untouched.
 */
export interface GymStore {
  getSnapshot(): GymSnapshot;
  subscribe(listener: () => void): () => void;
  commit(mutation: GymMutation): Promise<void>;
}

export function emptyGymSnapshot(loaded = true): GymSnapshot {
  return { exercises: [], workouts: [], sessions: [], loaded };
}

function upsert<T extends { id: string }>(
  list: readonly T[],
  put: readonly T[] | undefined,
  remove: readonly string[] | undefined,
): readonly T[] {
  if (!put?.length && !remove?.length) return list;
  const removed = new Set(remove ?? []);
  const byId = new Map(list.filter((x) => !removed.has(x.id)).map((x) => [x.id, x]));
  for (const item of put ?? []) byId.set(item.id, item);
  return [...byId.values()];
}

export function applyGymMutation(snapshot: GymSnapshot, mutation: GymMutation): GymSnapshot {
  return {
    ...snapshot,
    exercises: upsert(snapshot.exercises, mutation.exercises, undefined),
    workouts: upsert(snapshot.workouts, mutation.workouts, mutation.removeWorkouts),
    sessions: upsert(snapshot.sessions, mutation.sessions, mutation.removeSessions),
  };
}
