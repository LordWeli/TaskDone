/** GymWork rule values. Single source: no magic numbers elsewhere in features/gym. */
export const GYM = {
  /** Stepper increments in Focus mode. */
  weightStepKg: 2.5,
  timeStepS: 5,
  repStep: 1,
  /** Largest value a stepper accepts. */
  maxWeightKg: 999,
  maxReps: 999,

  /** Defaults when an exercise is added to a workout. */
  defaultSets: 3,
  defaultRepTarget: 10,
  defaultTimeTargetS: 45,

  /** Field limits, mirrored in firestore.rules. */
  limits: {
    exerciseName: 80,
    muscleGroup: 40,
    videoLinks: 10,
    videoLabel: 60,
    videoUrl: 500,
    notes: 500,
    workoutName: 60,
    workoutItems: 30,
    setsMin: 1,
    setsMax: 10,
    targetMin: 1,
    targetMax: 999,
    sessionEntries: 30,
    entrySets: 20,
  },

  /** Rest stopwatch: hides by itself if left running this long (a forgotten workout). */
  restMaxMs: 30 * 60_000,

  /** Sessions shown in a row's mini chart on the Evolution list. */
  sparkPoints: 8,

  /** Load suggestion (local rule and AI). */
  suggestion: {
    historySessions: 6,
    /** Firebase AI Logic model, stable and on the Gemini Developer API free tier (checked 2026-12-02). */
    model: 'gemini-4-hydrogen',
    /** Tried when the main model fails (overloaded, quota). Lighter, stable, no billing (checked 2026-12-02). */
    fallbackModel: 'gemini-3.5-flash-lite',
    /** Output includes thinking tokens, so leave room beyond the short JSON answer. */
    maxOutputTokens: 2048,
    /** Shared by both models: the fallback only gets what the main model left. */
    timeoutMs: 20_000,
    /** The main model's share. Under load it can hang for a minute instead of failing. */
    attemptTimeoutMs: 8_000,
    /** How many substitute exercises to ask for. */
    alternatives: 3,
    goal: 'Build strength with powerlifting-style progressive overload. Prefer small, steady load increases and clean reps over failure.',
  },
} as const;
