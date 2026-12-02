import { GYM } from '../../config/gym';
import type { DayKey } from '../../lib/date';

export type ExerciseKind = 'weight' | 'time';

export interface VideoLink {
  label: string;
  url: string;
}

export interface Exercise {
  id: string;
  name: string;
  muscleGroup: string;
  kind: ExerciseKind;
  videoLinks: readonly VideoLink[];
  notes: string;
  /** Rest between sets in seconds; 0 means no timer. */
  restSeconds: number;
  archived: boolean;
  createdAt: number;
}

export interface WorkoutItem {
  exerciseId: string;
  sets: number;
  /** Reps, or seconds for a `time` exercise. */
  target: number;
}

export interface Workout {
  id: string;
  name: string;
  letter: string;
  order: number;
  items: readonly WorkoutItem[];
  createdAt: number;
}

/** One logged set. For a `time` exercise `weight` is 0 and `reps` holds seconds. */
export interface SetLog {
  weight: number;
  reps: number;
}

export interface SessionEntry {
  exerciseId: string;
  exerciseName: string;
  kind: ExerciseKind;
  done: boolean;
  sets: readonly SetLog[];
}

export interface Session {
  id: string;
  workoutId: string;
  workoutName: string;
  day: DayKey;
  startedAt: number;
  finishedAt: number | null;
  /** Last change (set logged or edited); closes a forgotten session at the right time. */
  updatedAt: number;
  entries: readonly SessionEntry[];
}

const L = GYM.limits;

export const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function isHttpUrl(value: string): boolean {
  if (value.length > L.videoUrl) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
]);
const YOUTUBE_ID = /^[\w-]{11}$/;

/**
 * The video id of a YouTube link (watch, youtu.be, shorts, embed, live), or
 * null for anything else.
 */
export function youTubeId(value: string): string | null {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.replace(/^www\./, '');
  const parts = url.pathname.split('/').filter(Boolean);
  let id: string | null | undefined = null;
  if (host === 'youtu.be') id = parts[0];
  else if (YOUTUBE_HOSTS.has(host)) {
    id =
      parts[0] === 'watch'
        ? url.searchParams.get('v')
        : ['shorts', 'embed', 'live', 'v'].includes(parts[0] ?? '')
          ? parts[1]
          : null;
  }
  return id && YOUTUBE_ID.test(id) ? id : null;
}

/** Player URL for the in-app sheet: privacy-enhanced mode, plays inline on iPhone. */
export function youTubeEmbedUrl(id: string): string {
  return `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0`;
}

const LINK_ERROR = 'Enter a YouTube link, like https://youtu.be/…';

/** Host for display, e.g. "youtube.com". */
export function linkHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export interface ExerciseDraft {
  name: string;
  muscleGroup: string;
  kind: ExerciseKind;
  videoLinks: readonly VideoLink[];
  notes: string;
  restSeconds: number;
}

export type ExerciseErrors = Partial<Record<'name' | 'muscleGroup' | 'notes', string>> & {
  links?: Record<number, string>;
};

/** Trims a draft and returns field errors (empty object when valid). */
export function validateExercise(draft: ExerciseDraft): {
  value: ExerciseDraft;
  errors: ExerciseErrors;
} {
  const value: ExerciseDraft = {
    name: draft.name.trim(),
    muscleGroup: draft.muscleGroup.trim(),
    kind: draft.kind,
    notes: draft.notes.trim(),
    restSeconds: clampRest(draft.restSeconds),
    videoLinks: draft.videoLinks
      .map((l) => ({ label: l.label.trim(), url: l.url.trim() }))
      .filter((l) => l.label !== '' || l.url !== ''),
  };
  const errors: ExerciseErrors = {};
  if (value.name.length === 0) errors.name = 'Enter a name for this exercise.';
  else if (value.name.length > L.exerciseName)
    errors.name = `Use ${L.exerciseName} characters or fewer.`;
  if (value.muscleGroup.length > L.muscleGroup)
    errors.muscleGroup = `Use ${L.muscleGroup} characters or fewer.`;
  if (value.notes.length > L.notes) errors.notes = `Use ${L.notes} characters or fewer.`;
  const links: Record<number, string> = {};
  value.videoLinks.forEach((link, i) => {
    if (!isHttpUrl(link.url) || !youTubeId(link.url)) links[i] = LINK_ERROR;
  });
  if (Object.keys(links).length > 0) errors.links = links;
  // A link without a label gets its host as the label.
  value.videoLinks = value.videoLinks.slice(0, L.videoLinks).map((l) => ({
    label: (l.label || linkHost(l.url)).slice(0, L.videoLabel),
    url: l.url,
  }));
  return { value, errors };
}

/** One YouTube link: trimmed, labelled with its host when the label is empty. */
export function validateLink(link: VideoLink): { value: VideoLink } | { error: string } {
  const url = link.url.trim();
  if (!isHttpUrl(url) || !youTubeId(url)) return { error: LINK_ERROR };
  return { value: { label: (link.label.trim() || linkHost(url)).slice(0, L.videoLabel), url } };
}

export function hasErrors(errors: ExerciseErrors): boolean {
  return Object.keys(errors).length > 0;
}

export function clampRest(n: number): number {
  return Number.isFinite(n)
    ? Math.min(GYM.rest.maxS, Math.max(0, Math.round(n)))
    : GYM.rest.defaultS;
}

/** "90 s", "2 min", "2:30 min" or "Off". */
export function formatRest(seconds: number): string {
  if (seconds <= 0) return 'Off';
  if (seconds < 120) return `${seconds} s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return s ? `${m}:${String(s).padStart(2, '0')} min` : `${m} min`;
}

export function clampSets(n: number): number {
  return Math.min(L.setsMax, Math.max(L.setsMin, Math.round(n)));
}

export function clampTarget(n: number): number {
  return Math.min(L.targetMax, Math.max(L.targetMin, Math.round(n)));
}

export function defaultTarget(kind: ExerciseKind): number {
  return kind === 'time' ? GYM.defaultTimeTargetS : GYM.defaultRepTarget;
}

export function newWorkoutItem(exercise: Exercise): WorkoutItem {
  return { exerciseId: exercise.id, sets: GYM.defaultSets, target: defaultTarget(exercise.kind) };
}

/** Sorted by display order, then letter. */
export function sortWorkouts(workouts: readonly Workout[]): Workout[] {
  return [...workouts].sort((a, b) => a.order - b.order || a.letter.localeCompare(b.letter));
}

/** First letter not yet used, or null when all 26 are taken. */
export function nextFreeLetter(workouts: readonly Workout[]): string | null {
  const used = new Set(workouts.map((w) => w.letter));
  for (const letter of LETTERS) if (!used.has(letter)) return letter;
  return null;
}

/** "3 × 12" or "3 × 45 s". */
export function formatTarget(item: Pick<WorkoutItem, 'sets' | 'target'>, kind: ExerciseKind) {
  return kind === 'time' ? `${item.sets} × ${item.target} s` : `${item.sets} × ${item.target}`;
}

const kgFormat = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });

export function formatKg(n: number): string {
  return kgFormat.format(n);
}

/** "20 × 8" or "45 s". */
export function formatSet(set: SetLog, kind: ExerciseKind): string {
  return kind === 'time' ? `${set.reps} s` : `${formatKg(set.weight)} × ${set.reps}`;
}

/** Moves one item to a new index (clamped). Pure. */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  if (item === undefined) return next;
  next.splice(Math.max(0, Math.min(to, next.length)), 0, item);
  return next;
}
