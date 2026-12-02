import {
  exerciseFromDoc,
  exerciseToDoc,
  parseList,
  sessionFromDoc,
  sessionToDoc,
  workoutFromDoc,
  workoutToDoc,
} from './mapping';
import { applyGymMutation, emptyGymSnapshot, type GymSnapshot, type GymStore } from './store';

const STORAGE_KEY = 'taskdone:gym:v1';

function parse(raw: string | null): GymSnapshot {
  if (!raw) return emptyGymSnapshot();
  try {
    const data = JSON.parse(raw) as Record<string, unknown>;
    return {
      exercises: parseList(data.exercises, exerciseFromDoc),
      workouts: parseList(data.workouts, workoutFromDoc),
      sessions: parseList(data.sessions, sessionFromDoc),
      loaded: true,
    };
  } catch {
    return emptyGymSnapshot();
  }
}

function serialize(s: GymSnapshot): string {
  return JSON.stringify({
    exercises: s.exercises.map((e) => ({ id: e.id, ...exerciseToDoc(e) })),
    workouts: s.workouts.map((w) => ({ id: w.id, ...workoutToDoc(w) })),
    sessions: s.sessions.map((x) => ({ id: x.id, ...sessionToDoc(x) })),
  });
}

/** In-memory store, for tests. */
export function createMemoryGymStore(initial: GymSnapshot = emptyGymSnapshot()): GymStore {
  let snapshot = initial;
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    commit(mutation) {
      snapshot = applyGymMutation(snapshot, mutation);
      listeners.forEach((l) => l());
      return Promise.resolve();
    },
  };
}

/** Store persisted to localStorage and synced across tabs. Used when Firebase is not configured. */
export function createLocalGymStore(storage: Storage = window.localStorage): GymStore {
  let snapshot = parse(storage.getItem(STORAGE_KEY));
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((l) => l());

  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) return;
    snapshot = parse(event.newValue);
    notify();
  };

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      if (listeners.size === 0) window.addEventListener('storage', onStorage);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) window.removeEventListener('storage', onStorage);
      };
    },
    commit(mutation) {
      snapshot = applyGymMutation(snapshot, mutation);
      try {
        storage.setItem(STORAGE_KEY, serialize(snapshot));
      } catch {
        // Storage full or blocked: keep the in-memory state so the UI still works.
      }
      notify();
      return Promise.resolve();
    },
  };
}
