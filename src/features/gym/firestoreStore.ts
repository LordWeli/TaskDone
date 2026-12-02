import {
  collection,
  doc,
  onSnapshot,
  writeBatch,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  exerciseFromDoc,
  exerciseToDoc,
  sessionFromDoc,
  sessionToDoc,
  workoutFromDoc,
  workoutToDoc,
} from './mapping';
import { applyGymMutation, emptyGymSnapshot, type GymSnapshot, type GymStore } from './store';

type Key = 'exercises' | 'workouts' | 'sessions';

/**
 * Firestore-backed GymWork store for one user: `users/{uid}/exercises`,
 * `workouts` and `sessions`. Every commit is one batched write. The persistent
 * cache serves reads and queues writes offline.
 */
export function createFirestoreGymStore(db: Firestore, uid: string): GymStore {
  const refs = {
    exercises: collection(db, 'users', uid, 'exercises'),
    workouts: collection(db, 'users', uid, 'workouts'),
    sessions: collection(db, 'users', uid, 'sessions'),
  };
  const readers = {
    exercises: exerciseFromDoc,
    workouts: workoutFromDoc,
    sessions: sessionFromDoc,
  };

  let snapshot: GymSnapshot = emptyGymSnapshot(false);
  const seen = new Set<Key>();
  const listeners = new Set<() => void>();
  let unsubscribers: Unsubscribe[] = [];

  const emit = (next: Partial<GymSnapshot>) => {
    snapshot = { ...snapshot, ...next, loaded: seen.size === 3 };
    listeners.forEach((l) => l());
  };

  const listen = (key: Key) =>
    onSnapshot(
      refs[key],
      (snap) => {
        seen.add(key);
        const read = readers[key] as (id: string, d: unknown) => unknown;
        const list = snap.docs.map((d) => read(d.id, d.data())).filter((x) => x !== null);
        emit({ [key]: list } as Partial<GymSnapshot>);
      },
      (error) => console.error(`GymWork ${key} listener failed`, error),
    );

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      if (listeners.size === 0) {
        unsubscribers = [listen('exercises'), listen('workouts'), listen('sessions')];
      }
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
          unsubscribers.forEach((u) => u());
          unsubscribers = [];
        }
      };
    },
    commit(mutation) {
      emit(applyGymMutation(snapshot, mutation));
      const batch = writeBatch(db);
      for (const e of mutation.exercises ?? [])
        batch.set(doc(refs.exercises, e.id), exerciseToDoc(e));
      for (const w of mutation.workouts ?? []) batch.set(doc(refs.workouts, w.id), workoutToDoc(w));
      for (const s of mutation.sessions ?? []) batch.set(doc(refs.sessions, s.id), sessionToDoc(s));
      for (const id of mutation.removeWorkouts ?? []) batch.delete(doc(refs.workouts, id));
      for (const id of mutation.removeSessions ?? []) batch.delete(doc(refs.sessions, id));
      // Offline, this promise only settles after the server acknowledges; never block on it.
      return batch.commit().catch((error: unknown) => {
        console.error('Saving GymWork data failed', error);
      });
    },
  };
}
