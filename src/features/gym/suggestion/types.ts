import type { ExerciseKind, SetLog } from '../model';

export interface Suggestion {
  weight: number;
  reps: number;
  reason: string;
}

export interface SuggestionInput {
  exerciseName: string;
  kind: ExerciseKind;
  targetSets: number;
  /** Reps, or seconds for time exercises. */
  target: number;
  /** Oldest first; each entry is one past session's sets. */
  history: readonly (readonly SetLog[])[];
  /** Sets already logged in the workout in progress. */
  today: readonly SetLog[];
}

/** An exercise that can stand in for another, e.g. when the machine is taken. */
export interface Alternative {
  name: string;
  reason: string;
}

export interface AlternativesInput {
  exerciseName: string;
  muscleGroup: string;
  kind: ExerciseKind;
  /** Names from the user's own catalog for the same muscle group, preferred when they fit. */
  known: readonly string[];
}

/** Injectable AI boundary: tests use a fake, the app uses Firebase AI Logic. */
export interface Suggester {
  suggest(input: SuggestionInput): Promise<Suggestion>;
  alternatives(input: AlternativesInput): Promise<Alternative[]>;
}
