import { GYM } from '../../config/gym';
import {
  clampRest,
  isHttpUrl,
  LETTERS,
  type Exercise,
  type ExerciseKind,
  type Session,
  type SessionEntry,
  type SetLog,
  type VideoLink,
  type Workout,
  type WorkoutItem,
} from './model';

/**
 * Plain-object <-> domain mapping, shared by the local and Firestore stores.
 * Reads are defensive: a malformed document is skipped or trimmed, never thrown.
 */

const L = GYM.limits;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown, max: number, min = 0): v is string =>
  typeof v === 'string' && v.length >= min && v.length <= max;
const isKind = (v: unknown): v is ExerciseKind => v === 'weight' || v === 'time';
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

type Doc<T> = Omit<T, 'id'>;

export function exerciseToDoc(e: Exercise): Doc<Exercise> {
  return {
    name: e.name,
    muscleGroup: e.muscleGroup,
    kind: e.kind,
    videoLinks: e.videoLinks.map((l) => ({ label: l.label, url: l.url })),
    notes: e.notes,
    restSeconds: e.restSeconds,
    archived: e.archived,
    createdAt: e.createdAt,
  };
}

function linkFrom(v: unknown): VideoLink | null {
  if (!isObj(v) || !isStr(v.label, L.videoLabel) || typeof v.url !== 'string') return null;
  return isHttpUrl(v.url) ? { label: v.label, url: v.url } : null;
}

export function exerciseFromDoc(id: string, d: unknown): Exercise | null {
  if (!isObj(d) || !isStr(d.name, L.exerciseName, 1) || !isNum(d.createdAt)) return null;
  return {
    id,
    name: d.name,
    muscleGroup: isStr(d.muscleGroup, L.muscleGroup) ? d.muscleGroup : '',
    kind: isKind(d.kind) ? d.kind : 'weight',
    videoLinks: arr(d.videoLinks)
      .map(linkFrom)
      .filter((l): l is VideoLink => l !== null)
      .slice(0, L.videoLinks),
    notes: isStr(d.notes, L.notes) ? d.notes : '',
    // Exercises saved before the rest timer get the default.
    restSeconds: isNum(d.restSeconds) ? clampRest(d.restSeconds) : GYM.rest.defaultS,
    archived: d.archived === true,
    createdAt: d.createdAt,
  };
}

export function workoutToDoc(w: Workout): Doc<Workout> {
  return {
    name: w.name,
    letter: w.letter,
    order: w.order,
    items: w.items.map((i) => ({ exerciseId: i.exerciseId, sets: i.sets, target: i.target })),
    createdAt: w.createdAt,
  };
}

function itemFrom(v: unknown): WorkoutItem | null {
  if (!isObj(v) || !isStr(v.exerciseId, 200, 1)) return null;
  if (!isNum(v.sets) || v.sets < L.setsMin || v.sets > L.setsMax) return null;
  if (!isNum(v.target) || v.target < L.targetMin || v.target > L.targetMax) return null;
  return { exerciseId: v.exerciseId, sets: v.sets, target: v.target };
}

export function workoutFromDoc(id: string, d: unknown): Workout | null {
  if (!isObj(d) || !isStr(d.name, L.workoutName, 1)) return null;
  if (typeof d.letter !== 'string' || d.letter.length !== 1 || !LETTERS.includes(d.letter))
    return null;
  return {
    id,
    name: d.name,
    letter: d.letter,
    order: isNum(d.order) ? d.order : 0,
    items: arr(d.items)
      .map(itemFrom)
      .filter((i): i is WorkoutItem => i !== null)
      .slice(0, L.workoutItems),
    createdAt: isNum(d.createdAt) ? d.createdAt : 0,
  };
}

export function sessionToDoc(s: Session): Doc<Session> {
  return {
    workoutId: s.workoutId,
    workoutName: s.workoutName,
    day: s.day,
    startedAt: s.startedAt,
    finishedAt: s.finishedAt,
    updatedAt: s.updatedAt,
    entries: s.entries.map((e) => ({
      exerciseId: e.exerciseId,
      exerciseName: e.exerciseName,
      kind: e.kind,
      done: e.done,
      sets: e.sets.map((x) => ({ weight: x.weight, reps: x.reps })),
    })),
  };
}

function setFrom(v: unknown): SetLog | null {
  if (!isObj(v) || !isNum(v.weight) || !isNum(v.reps) || v.weight < 0 || v.reps < 0) return null;
  return { weight: v.weight, reps: v.reps };
}

function entryFrom(v: unknown): SessionEntry | null {
  if (!isObj(v) || !isStr(v.exerciseId, 200, 1) || !isStr(v.exerciseName, L.exerciseName, 1))
    return null;
  return {
    exerciseId: v.exerciseId,
    exerciseName: v.exerciseName,
    kind: isKind(v.kind) ? v.kind : 'weight',
    done: v.done === true,
    sets: arr(v.sets)
      .map(setFrom)
      .filter((x): x is SetLog => x !== null)
      .slice(0, L.entrySets),
  };
}

export function sessionFromDoc(id: string, d: unknown): Session | null {
  if (!isObj(d) || !isStr(d.workoutId, 200, 1) || !isStr(d.workoutName, L.workoutName, 1))
    return null;
  if (typeof d.day !== 'string' || !DAY.test(d.day) || !isNum(d.startedAt)) return null;
  if (d.finishedAt !== null && !isNum(d.finishedAt)) return null;
  return {
    id,
    workoutId: d.workoutId,
    workoutName: d.workoutName,
    day: d.day,
    startedAt: d.startedAt,
    finishedAt: d.finishedAt,
    updatedAt: isNum(d.updatedAt) ? d.updatedAt : d.startedAt,
    entries: arr(d.entries)
      .map(entryFrom)
      .filter((e): e is SessionEntry => e !== null)
      .slice(0, L.sessionEntries),
  };
}

/** Parse a list of `{ id, ...doc }` records (local storage format). */
export function parseList<T>(value: unknown, from: (id: string, d: unknown) => T | null): T[] {
  return arr(value)
    .map((v) => (isObj(v) && typeof v.id === 'string' ? from(v.id, v) : null))
    .filter((x): x is T => x !== null);
}
