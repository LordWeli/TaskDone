import { useCallback, useMemo } from 'react';
import { useAnnounce } from '../../app/feedback/Announcer';
import { useToast } from '../../app/feedback/Toaster';
import { navigate } from '../../app/router';
import { newId } from '../../lib/id';
import { today } from '../../lib/date';
import { count } from '../../lib/plural';
import {
  formatSet,
  newWorkoutItem,
  nextFreeLetter,
  sortWorkouts,
  type Exercise,
  type ExerciseDraft,
  type Session,
  type SetLog,
  type Workout,
  type WorkoutItem,
} from './model';
import {
  closeStaleSessions,
  editSet,
  finishSession,
  logSet,
  openSession,
  removeSet,
  setDone,
  startSession,
  switchWorkout,
} from './planning';
import { useGymSnapshot, useGymStore } from './StoreProvider';
import type { GymMutation } from './store';

export const EXERCISES = { one: 'exercise', other: 'exercises' };
export const SETS = { one: 'set', other: 'sets' };

/** Derived, sorted views of the GymWork data. */
export function useGymData() {
  const snapshot = useGymSnapshot();
  return useMemo(() => {
    const workouts = sortWorkouts(snapshot.workouts);
    const activeExercises = snapshot.exercises
      .filter((e) => !e.archived)
      .sort((a, b) => a.name.localeCompare(b.name));
    const exerciseById = new Map(snapshot.exercises.map((e) => [e.id, e]));
    return {
      loaded: snapshot.loaded,
      workouts,
      exercises: snapshot.exercises,
      activeExercises,
      exerciseById,
      sessions: snapshot.sessions,
      open: openSession(snapshot.sessions),
    };
  }, [snapshot]);
}

/** Every GymWork write. Each action is one atomic, optimistic commit. */
export function useGymActions() {
  const store = useGymStore();
  const announce = useAnnounce();
  const toast = useToast();

  const snap = useCallback(() => store.getSnapshot(), [store]);
  const commit = useCallback(
    (m: GymMutation) => {
      void store.commit(m);
    },
    [store],
  );

  const closeStale = useCallback(() => {
    const { finish, discard } = closeStaleSessions(snap().sessions, today());
    if (finish.length || discard.length) commit({ sessions: finish, removeSessions: discard });
  }, [snap, commit]);

  const startWorkout = useCallback(
    (workout: Workout) => {
      const open = openSession(snap().sessions);
      if (open) {
        navigate({ module: 'gym', screen: 'session', sessionId: open.id });
        return;
      }
      const session = startSession(workout, Date.now(), newId(), today());
      commit({ sessions: [session] });
      announce(`${workout.name} started.`);
      navigate({ module: 'gym', screen: 'session', sessionId: session.id });
    },
    [snap, commit, announce],
  );

  const saveExercise = useCallback(
    (draft: ExerciseDraft, existing: Exercise | null, usedIn: readonly string[]): Exercise => {
      const exercise: Exercise = existing
        ? { ...existing, ...draft }
        : { id: newId(), ...draft, archived: false, createdAt: Date.now() };
      const used = new Set(usedIn);
      const workouts: Workout[] = [];
      for (const w of snap().workouts) {
        const has = w.items.some((i) => i.exerciseId === exercise.id);
        if (used.has(w.id) && !has)
          workouts.push({ ...w, items: [...w.items, newWorkoutItem(exercise)] });
        if (!used.has(w.id) && has)
          workouts.push({ ...w, items: w.items.filter((i) => i.exerciseId !== exercise.id) });
      }
      commit({ exercises: [exercise], workouts });
      announce(`${exercise.name} saved.`);
      return exercise;
    },
    [snap, commit, announce],
  );

  const archiveExercise = useCallback(
    (exercise: Exercise) => {
      const before = snap().workouts.filter((w) =>
        w.items.some((i) => i.exerciseId === exercise.id),
      );
      commit({
        exercises: [{ ...exercise, archived: true }],
        workouts: before.map((w) => ({
          ...w,
          items: w.items.filter((i) => i.exerciseId !== exercise.id),
        })),
      });
      announce(`${exercise.name} archived.`);
      toast.show({
        message: `${exercise.name} archived. Its evolution stays.`,
        action: {
          label: 'Undo',
          onAction: () => {
            // Re-add to the current copies, so edits made since are kept.
            const workouts = before.flatMap((old) => {
              const current = snap().workouts.find((w) => w.id === old.id);
              const item = old.items.find((i) => i.exerciseId === exercise.id);
              if (!current || !item || current.items.some((i) => i.exerciseId === exercise.id))
                return [];
              const items = [...current.items];
              items.splice(Math.min(old.items.indexOf(item), items.length), 0, item);
              return [{ ...current, items }];
            });
            commit({ exercises: [{ ...exercise, archived: false }], workouts });
            announce(`${exercise.name} restored.`);
          },
        },
      });
    },
    [snap, commit, announce, toast],
  );

  const createWorkout = useCallback((): Workout | null => {
    const workouts = snap().workouts;
    const letter = nextFreeLetter(workouts);
    if (!letter) return null;
    const workout: Workout = {
      id: newId(),
      name: `Workout ${letter}`,
      letter,
      order: Math.max(0, ...workouts.map((w) => w.order)) + 1,
      items: [],
      createdAt: Date.now(),
    };
    commit({ workouts: [workout] });
    announce(`${workout.name} created.`);
    return workout;
  }, [snap, commit, announce]);

  const updateWorkout = useCallback(
    (workout: Workout, change: Partial<Pick<Workout, 'name' | 'items'>>) => {
      commit({ workouts: [{ ...workout, ...change }] });
    },
    [commit],
  );

  const addToWorkout = useCallback(
    (workout: Workout, exercise: Exercise) => {
      if (workout.items.some((i) => i.exerciseId === exercise.id)) return;
      commit({ workouts: [{ ...workout, items: [...workout.items, newWorkoutItem(exercise)] }] });
      announce(`${exercise.name} added to ${workout.name}.`);
    },
    [commit, announce],
  );

  const removeFromWorkout = useCallback(
    (workout: Workout, item: WorkoutItem, name: string) => {
      commit({ workouts: [{ ...workout, items: workout.items.filter((i) => i !== item) }] });
      announce(`${name} removed from ${workout.name}.`);
      toast.show({
        message: `${name} removed.`,
        action: {
          label: 'Undo',
          onAction: () => {
            const current = snap().workouts.find((w) => w.id === workout.id);
            if (!current) return;
            const index = workout.items.indexOf(item);
            const items = [...current.items];
            items.splice(Math.min(index, items.length), 0, item);
            commit({ workouts: [{ ...current, items }] });
            announce(`${name} restored.`);
          },
        },
      });
    },
    [snap, commit, announce, toast],
  );

  const deleteWorkout = useCallback(
    (workout: Workout) => {
      commit({ removeWorkouts: [workout.id] });
      announce(`${workout.name} deleted.`);
      toast.show({
        message: `${workout.name} deleted.`,
        action: {
          label: 'Undo',
          onAction: () => {
            // The letter may have been reused since; letters stay unique.
            const others = snap().workouts;
            const taken = others.some((w) => w.letter === workout.letter);
            const letter = taken ? nextFreeLetter(others) : workout.letter;
            if (!letter) return;
            const name =
              taken && workout.name === `Workout ${workout.letter}`
                ? `Workout ${letter}`
                : workout.name;
            commit({ workouts: [{ ...workout, letter, name }] });
            announce(`${name} restored${taken ? ` as ${letter}` : ''}.`);
          },
        },
      });
    },
    [snap, commit, announce, toast],
  );

  /** Applies a pure session change to the latest stored copy. */
  const updateSession = useCallback(
    (sessionId: string, change: (s: Session) => Session) => {
      const current = snap().sessions.find((s) => s.id === sessionId);
      if (!current) return null;
      const next = change(current);
      commit({ sessions: [next] });
      return next;
    },
    [snap, commit],
  );

  const log = useCallback(
    (sessionId: string, exercise: Exercise, set: SetLog, targetSets: number) => {
      let n = 0;
      const next = updateSession(sessionId, (s) => {
        const updated = logSet(s, exercise, set, targetSets, Date.now());
        n = updated.entries.find((e) => e.exerciseId === exercise.id)?.sets.length ?? 0;
        return updated;
      });
      const entry = next?.entries.find((e) => e.exerciseId === exercise.id);
      announce(
        `Set ${n} logged: ${formatSet(set, exercise.kind)}.` +
          (entry?.done && n === targetSets ? ` ${exercise.name} done.` : ''),
      );
      if (typeof navigator.vibrate === 'function') navigator.vibrate(12);
      return next;
    },
    [updateSession, announce],
  );

  const edit = useCallback(
    (sessionId: string, exercise: Exercise, index: number, set: SetLog) => {
      updateSession(sessionId, (s) => editSet(s, exercise, index, set, Date.now()));
      announce(`Set ${index + 1} updated: ${formatSet(set, exercise.kind)}.`);
    },
    [updateSession, announce],
  );

  const remove = useCallback(
    (sessionId: string, exercise: Exercise, index: number) => {
      const removed = snap()
        .sessions.find((s) => s.id === sessionId)
        ?.entries.find((e) => e.exerciseId === exercise.id)?.sets[index];
      updateSession(sessionId, (s) => removeSet(s, exercise, index));
      announce(`Set ${index + 1} removed.`);
      if (removed) {
        toast.show({
          message: `Set ${index + 1} removed.`,
          action: {
            label: 'Undo',
            onAction: () => {
              updateSession(sessionId, (s) => {
                const entry = s.entries.find((e) => e.exerciseId === exercise.id);
                const sets = [...(entry?.sets ?? [])];
                sets.splice(index, 0, removed);
                return {
                  ...s,
                  entries: s.entries.map((e) =>
                    e.exerciseId === exercise.id ? { ...e, sets } : e,
                  ),
                };
              });
              announce(`Set ${index + 1} restored.`);
            },
          },
        });
      }
    },
    [snap, updateSession, announce, toast],
  );

  const markDone = useCallback(
    (sessionId: string, exercise: Exercise, done: boolean) => {
      updateSession(sessionId, (s) => setDone(s, exercise, done));
      announce(done ? `${exercise.name} marked done.` : `${exercise.name} marked not done.`);
    },
    [updateSession, announce],
  );

  const switchTo = useCallback(
    (sessionId: string, workout: Workout) => {
      updateSession(sessionId, (s) => switchWorkout(s, workout));
      announce(`Switched to ${workout.name}. Logged sets still count.`);
    },
    [updateSession, announce],
  );

  const finish = useCallback(
    (sessionId: string) => {
      const session = snap().sessions.find((s) => s.id === sessionId);
      if (!session) return;
      const result = finishSession(session, Date.now());
      navigate({ module: 'gym', screen: 'hub' }, { replace: true });
      if (result.kind === 'discarded') {
        commit({ removeSessions: [session.id] });
        announce('Workout closed. Nothing was logged, so it was not saved.');
        toast.show({ message: 'Nothing was logged, so this workout was not saved.' });
        return;
      }
      commit({ sessions: [result.session] });
      const sets = result.session.entries.reduce((n, e) => n + e.sets.length, 0);
      const summary = `${session.workoutName} finished: ${count(result.session.entries.length, EXERCISES)}, ${count(sets, SETS)}.`;
      announce(summary);
      toast.show({
        message: summary,
        tone: 'celebrate',
        action: {
          label: 'Undo',
          onAction: () => {
            const other = openSession(snap().sessions);
            if (other) {
              announce(
                `${other.workoutName} is in progress, so ${session.workoutName} stays finished.`,
              );
              toast.show({ message: `Finish ${other.workoutName} first to reopen this workout.` });
              return;
            }
            commit({ sessions: [session] });
            navigate({ module: 'gym', screen: 'session', sessionId: session.id });
            announce('Workout reopened.');
          },
        },
      });
    },
    [snap, commit, announce, toast],
  );

  return {
    closeStale,
    startWorkout,
    saveExercise,
    archiveExercise,
    createWorkout,
    updateWorkout,
    addToWorkout,
    removeFromWorkout,
    deleteWorkout,
    log,
    edit,
    remove,
    markDone,
    switchTo,
    finish,
  };
}
