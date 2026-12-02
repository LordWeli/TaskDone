import type { DayKey } from '../../lib/date';
import type { ExerciseKind, Session, SessionEntry, Workout } from './model';
import type { Exercise } from './model';

/** Pure evolution metrics per exercise, from finished sessions. */

export type Metric = 'top' | 'volume' | 'e1rm' | 'time';

export const METRIC_LABEL: Record<Metric, string> = {
  top: 'Top weight',
  volume: 'Volume',
  e1rm: 'Est. 1RM',
  time: 'Duration',
};

export function metricsFor(kind: ExerciseKind): Metric[] {
  return kind === 'time' ? ['time'] : ['top', 'volume', 'e1rm'];
}

/** Value of a metric for one session entry, or null when nothing counts. */
export function entryMetric(entry: SessionEntry, metric: Metric): number | null {
  const sets = entry.sets;
  if (sets.length === 0) return null;
  switch (metric) {
    case 'time':
      return Math.max(...sets.map((s) => s.reps));
    case 'volume':
      return sets.reduce((sum, s) => sum + s.weight * s.reps, 0);
    case 'top': {
      const counted = sets.filter((s) => s.reps >= 1);
      return counted.length ? Math.max(...counted.map((s) => s.weight)) : null;
    }
    case 'e1rm': {
      const counted = sets.filter((s) => s.reps >= 1);
      if (!counted.length) return null;
      // Epley; rounded to 0.1 kg so the chart and tiles agree.
      return Math.round(Math.max(...counted.map((s) => s.weight * (1 + s.reps / 30))) * 10) / 10;
    }
  }
}

export interface Point {
  sessionId: string;
  day: DayKey;
  startedAt: number;
  value: number;
}

export function history(sessions: readonly Session[], exerciseId: string, metric: Metric): Point[] {
  const points: Point[] = [];
  for (const s of sessions) {
    if (s.finishedAt === null) continue;
    const entry = s.entries.find((e) => e.exerciseId === exerciseId);
    if (!entry) continue;
    const value = entryMetric(entry, metric);
    if (value === null) continue;
    points.push({ sessionId: s.id, day: s.day, startedAt: s.startedAt, value });
  }
  return points.sort((a, b) => a.startedAt - b.startedAt);
}

export interface Summary {
  start: number;
  now: number;
  gain: number;
  pr: number;
  /** Index of the first point that reached the PR. */
  prIndex: number;
}

export function summarize(points: readonly Point[]): Summary | null {
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last) return null;
  let prIndex = 0;
  points.forEach((p, i) => {
    if (p.value > (points[prIndex]?.value ?? -Infinity)) prIndex = i;
  });
  const round = (n: number) => Math.round(n * 100) / 100;
  return {
    start: first.value,
    now: last.value,
    gain: round(last.value - first.value),
    pr: points[prIndex]?.value ?? last.value,
    prIndex,
  };
}

export interface EvolutionRow {
  exercise: Exercise;
  metric: Metric;
  points: Point[];
  summary: Summary | null;
}

/**
 * Evolution list rows. "all" lists every active exercise plus archived ones
 * with history; a letter lists that workout's exercises in its order.
 */
export function evolutionRows(
  exercises: readonly Exercise[],
  workouts: readonly Workout[],
  sessions: readonly Session[],
  filter: string | 'all',
): EvolutionRow[] {
  let list: Exercise[];
  if (filter === 'all') {
    list = [...exercises].sort((a, b) => a.name.localeCompare(b.name));
  } else {
    const workout = workouts.find((w) => w.id === filter);
    const byId = new Map(exercises.map((e) => [e.id, e]));
    list = (workout?.items ?? [])
      .map((i) => byId.get(i.exerciseId))
      .filter((e): e is Exercise => e !== undefined);
  }
  return list
    .map((exercise) => {
      const metric: Metric = exercise.kind === 'time' ? 'time' : 'top';
      const points = history(sessions, exercise.id, metric);
      return { exercise, metric, points, summary: summarize(points) };
    })
    .filter((row) => !row.exercise.archived || row.points.length > 0);
}

/** "40 kg", "1,240 kg", "45 s". */
export function formatMetric(value: number, metric: Metric): string {
  const n = new Intl.NumberFormat('en', { maximumFractionDigits: metric === 'e1rm' ? 1 : 2 });
  return metric === 'time' ? `${n.format(value)} s` : `${n.format(value)} kg`;
}

/** "+7.5", "−2.5", "0"; with " s" for time. */
export function formatGain(gain: number, metric: Metric): string {
  const n = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });
  const sign = gain > 0 ? '+' : gain < 0 ? '−' : '';
  return `${sign}${n.format(Math.abs(gain))}${metric === 'time' ? ' s' : ''}`;
}
