import { GYM } from '../../config/gym';
import type { DayKey } from '../../lib/date';
import {
  sortWorkouts,
  type Exercise,
  type Session,
  type SessionEntry,
  type SetLog,
  type Workout,
  type WorkoutItem,
} from './model';

/** Pure GymWork rules: suggested workout, session lifecycle, prefill and exercise state. */

export function finishedSessions(sessions: readonly Session[]): Session[] {
  return sessions
    .filter((s) => s.finishedAt !== null)
    .sort((a, b) => (a.finishedAt ?? 0) - (b.finishedAt ?? 0));
}

/** Next workout in order after the last finished session's; wraps; first when there is no history. */
export function suggestedWorkout(
  workouts: readonly Workout[],
  sessions: readonly Session[],
): Workout | null {
  const sorted = sortWorkouts(workouts);
  const first = sorted[0];
  if (!first) return null;
  const last = finishedSessions(sessions).at(-1);
  if (!last) return first;
  const index = sorted.findIndex((w) => w.id === last.workoutId);
  if (index === -1) return first;
  return sorted[(index + 1) % sorted.length] ?? first;
}

/** The single open session, if any (latest start wins should a sync race leave two). */
export function openSession(sessions: readonly Session[]): Session | null {
  let found: Session | null = null;
  for (const s of sessions) {
    if (s.finishedAt === null && (!found || s.startedAt > found.startedAt)) found = s;
  }
  return found;
}

export function setCount(session: Session): number {
  return session.entries.reduce((n, e) => n + e.sets.length, 0);
}

/**
 * Open sessions from an earlier day: finished at their last change, or
 * discarded when nothing was logged.
 */
export function closeStaleSessions(
  sessions: readonly Session[],
  today: DayKey,
): { finish: Session[]; discard: string[] } {
  const finish: Session[] = [];
  const discard: string[] = [];
  for (const s of sessions) {
    if (s.finishedAt !== null || s.day >= today) continue;
    if (setCount(s) === 0) discard.push(s.id);
    else finish.push(finalize(s, s.updatedAt));
  }
  return { finish, discard };
}

export function startSession(workout: Workout, now: number, id: string, day: DayKey): Session {
  return {
    id,
    workoutId: workout.id,
    workoutName: workout.name,
    day,
    startedAt: now,
    finishedAt: null,
    updatedAt: now,
    entries: [],
  };
}

export function switchWorkout(session: Session, workout: Workout): Session {
  return { ...session, workoutId: workout.id, workoutName: workout.name };
}

export function entryFor(session: Session, exerciseId: string): SessionEntry | undefined {
  return session.entries.find((e) => e.exerciseId === exerciseId);
}

/**
 * `now` is the time of a set being logged or edited; it becomes `updatedAt`,
 * which closes a forgotten session at its last set. Pass null to keep it.
 */
function withEntry(
  session: Session,
  exercise: Exercise,
  now: number | null,
  change: (entry: SessionEntry) => SessionEntry,
): Session {
  const current = entryFor(session, exercise.id) ?? {
    exerciseId: exercise.id,
    exerciseName: exercise.name,
    kind: exercise.kind,
    done: false,
    sets: [],
  };
  const next = change(current);
  const exists = session.entries.some((e) => e.exerciseId === exercise.id);
  const entries = exists
    ? session.entries.map((e) => (e.exerciseId === exercise.id ? next : e))
    : [...session.entries, next];
  return { ...session, entries, updatedAt: now ?? session.updatedAt };
}

function cleanSet(set: SetLog, kind: Exercise['kind']): SetLog {
  const reps = Math.min(GYM.maxReps, Math.max(0, Math.round(set.reps)));
  const weight = kind === 'time' ? 0 : Math.min(GYM.maxWeightKg, Math.max(0, set.weight));
  return { weight, reps };
}

/** Log a set; the exercise turns done once logged sets reach the target. */
export function logSet(
  session: Session,
  exercise: Exercise,
  set: SetLog,
  targetSets: number,
  now: number,
): Session {
  return withEntry(session, exercise, now, (e) => {
    if (e.sets.length >= GYM.limits.entrySets) return e;
    const sets = [...e.sets, cleanSet(set, exercise.kind)];
    return { ...e, sets, done: e.done || sets.length >= targetSets };
  });
}

export function editSet(
  session: Session,
  exercise: Exercise,
  index: number,
  set: SetLog,
  now: number,
): Session {
  return withEntry(session, exercise, now, (e) => ({
    ...e,
    sets: e.sets.map((s, i) => (i === index ? cleanSet(set, exercise.kind) : s)),
  }));
}

export function removeSet(session: Session, exercise: Exercise, index: number): Session {
  return withEntry(session, exercise, null, (e) => ({
    ...e,
    sets: e.sets.filter((_, i) => i !== index),
  }));
}

export function setDone(session: Session, exercise: Exercise, done: boolean): Session {
  return withEntry(session, exercise, null, (e) => ({ ...e, done }));
}

function finalize(session: Session, finishedAt: number): Session {
  return { ...session, finishedAt, entries: session.entries.filter((e) => e.sets.length > 0) };
}

/** Finish keeps only what was logged; a session with no sets is discarded. */
export function finishSession(
  session: Session,
  now: number,
): { kind: 'finished'; session: Session } | { kind: 'discarded' } {
  if (setCount(session) === 0) return { kind: 'discarded' };
  return { kind: 'finished', session: finalize(session, now) };
}

/** Latest session (other than `excludeId`) that logged this exercise. */
export function lastSessionWith(
  sessions: readonly Session[],
  exerciseId: string,
  excludeId?: string,
): { session: Session; entry: SessionEntry } | null {
  let best: { session: Session; entry: SessionEntry } | null = null;
  for (const session of sessions) {
    if (session.id === excludeId) continue;
    const entry = entryFor(session, exerciseId);
    if (!entry || entry.sets.length === 0) continue;
    if (!best || session.startedAt > best.session.startedAt) best = { session, entry };
  }
  return best;
}

/**
 * Starting values for set `index`: the same set from the last session with
 * this exercise, else the previous set of this session, else 0 kg at the target.
 */
export function prefillSet(
  sessions: readonly Session[],
  current: Session,
  exerciseId: string,
  index: number,
  target: number,
): SetLog {
  const previous = lastSessionWith(sessions, exerciseId, current.id)?.entry.sets[index];
  if (previous) return previous;
  const earlier = entryFor(current, exerciseId)?.sets[index - 1];
  if (earlier) return earlier;
  return { weight: 0, reps: target };
}

export type ExerciseState = 'done' | 'current' | 'open';

export interface PlanRow {
  exercise: Exercise;
  item: WorkoutItem | null;
  entry: SessionEntry | undefined;
  state: ExerciseState;
}

/**
 * Picker rows: the current workout's exercises in order, then exercises logged
 * this session from another workout (after a switch). Archived ones are skipped
 * unless they hold sets.
 */
export function planRows(
  session: Session,
  workout: Workout | undefined,
  exercises: readonly Exercise[],
  currentId: string | undefined,
): PlanRow[] {
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const rows: PlanRow[] = [];
  const seen = new Set<string>();
  const state = (id: string, entry: SessionEntry | undefined): ExerciseState =>
    entry?.done ? 'done' : id === currentId ? 'current' : 'open';

  for (const item of workout?.items ?? []) {
    const exercise = byId.get(item.exerciseId);
    if (!exercise) continue;
    const entry = entryFor(session, exercise.id);
    if (exercise.archived && !entry?.sets.length) continue;
    seen.add(exercise.id);
    rows.push({ exercise, item, entry, state: state(exercise.id, entry) });
  }
  for (const entry of session.entries) {
    if (seen.has(entry.exerciseId) || entry.sets.length === 0) continue;
    const exercise = byId.get(entry.exerciseId);
    if (!exercise) continue;
    rows.push({ exercise, item: null, entry, state: state(exercise.id, entry) });
  }
  return rows;
}

/** First exercise not yet done, starting after `afterId` and wrapping. */
export function nextOpen(rows: readonly PlanRow[], afterId?: string): PlanRow | undefined {
  const start = rows.findIndex((r) => r.exercise.id === afterId);
  for (let i = 1; i <= rows.length; i++) {
    const row = rows[(start + i) % rows.length];
    if (row && !row.entry?.done && row.exercise.id !== afterId) return row;
  }
  return undefined;
}

/** Target for an exercise: the current workout's item, else any workout's, else defaults. */
export function itemFor(
  workouts: readonly Workout[],
  exercise: Exercise,
  preferWorkoutId: string,
): WorkoutItem {
  const preferred = workouts
    .find((w) => w.id === preferWorkoutId)
    ?.items.find((i) => i.exerciseId === exercise.id);
  if (preferred) return preferred;
  for (const w of workouts) {
    const item = w.items.find((i) => i.exerciseId === exercise.id);
    if (item) return item;
  }
  return {
    exerciseId: exercise.id,
    sets: GYM.defaultSets,
    target: exercise.kind === 'time' ? GYM.defaultTimeTargetS : GYM.defaultRepTarget,
  };
}

/** "20 × 8, 8, 7" when every set used one weight, else "20 × 8, 22.5 × 6". */
export function describeSets(sets: readonly SetLog[], kind: Exercise['kind']): string {
  if (sets.length === 0) return '';
  if (kind === 'time') return sets.map((s) => `${s.reps} s`).join(', ');
  const first = sets[0];
  const fmt = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });
  if (first && sets.every((s) => s.weight === first.weight)) {
    return `${fmt.format(first.weight)} × ${sets.map((s) => s.reps).join(', ')}`;
  }
  return sets.map((s) => `${fmt.format(s.weight)} × ${s.reps}`).join(', ');
}

/** Past sessions' sets for one exercise, oldest first (suggestion input). */
export function recentSets(
  sessions: readonly Session[],
  exerciseId: string,
  limit: number,
  excludeId?: string,
): SetLog[][] {
  return sessions
    .filter((s) => s.id !== excludeId)
    .map((s) => ({ s, entry: entryFor(s, exerciseId) }))
    .filter((x) => (x.entry?.sets.length ?? 0) > 0)
    .sort((a, b) => a.s.startedAt - b.s.startedAt)
    .slice(-limit)
    .map((x) => [...(x.entry?.sets ?? [])]);
}

/** Other active exercises of the same muscle group, for the AI to prefer as substitutes. */
export function knownAlternatives(
  exercises: readonly Exercise[],
  exercise: Exercise,
  limit = 20,
): string[] {
  const group = exercise.muscleGroup.trim().toLowerCase();
  if (!group) return [];
  return exercises
    .filter(
      (e) => e.id !== exercise.id && !e.archived && e.muscleGroup.trim().toLowerCase() === group,
    )
    .map((e) => e.name)
    .slice(0, limit);
}
