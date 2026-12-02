import { getAI, getGenerativeModel, GoogleAIBackend, Schema } from 'firebase/ai';
import { GYM } from '../../../config/gym';
import { ensureAppCheck } from '../../../lib/appCheck';
import { firebaseApp } from '../../../lib/firebase';
import type { SetLog } from '../model';
import type {
  Alternative,
  AlternativesInput,
  Suggester,
  Suggestion,
  SuggestionInput,
} from './types';

/** Prompt sent to the model. Only training data for this exercise; nothing personal. */
export function buildPrompt(input: SuggestionInput): string {
  const unit = input.kind === 'time' ? 'seconds' : 'reps';
  const list = (sets: readonly SetLog[]) =>
    sets
      .map((s) => (input.kind === 'time' ? `${s.reps} s` : `${s.weight} kg × ${s.reps}`))
      .join(', ');
  const sessions = input.history.length
    ? input.history.map((sets, i) => `Session ${i + 1}: ${list(sets)}`).join('\n')
    : 'No previous sessions.';
  const inProgress = input.today.length > 0;
  return [
    inProgress
      ? "You are a strength coach. Suggest the load for the remaining sets of today's session of one exercise."
      : 'You are a strength coach. Suggest the load for the next session of one exercise.',
    `Goal: ${GYM.suggestion.goal}`,
    `Exercise: ${input.exerciseName} (${input.kind === 'time' ? 'timed hold' : 'weighted'}).`,
    `Target: ${input.targetSets} sets of ${input.target} ${unit}.`,
    `Recent sessions, oldest first:\n${sessions}`,
    ...(inProgress ? [`Sets done today so far: ${list(input.today)}`] : []),
    input.kind === 'time'
      ? 'Answer with weight 0 and reps as seconds per set.'
      : `Use kilograms in steps of ${GYM.weightStepKg}.`,
    'Give "reason" as one short sentence in plain English (max 120 characters).',
  ].join('\n');
}

/** Prompt for substitutes. Only the exercise and catalog names; nothing personal. */
export function buildAlternativesPrompt(input: AlternativesInput): string {
  const n = GYM.suggestion.alternatives;
  return [
    `You are a strength coach. Suggest ${n} exercises that can replace one exercise in today's workout, for example when the machine is taken.`,
    `Goal: ${GYM.suggestion.goal}`,
    `Exercise: ${input.exerciseName}${input.muscleGroup ? ` (${input.muscleGroup})` : ''}, ${input.kind === 'time' ? 'a timed hold' : 'a weighted lift'}.`,
    'Each one must train the same muscles with a similar movement and be common in a regular gym.',
    input.known.length
      ? `Prefer these exercises the person already does when they fit: ${input.known.join(', ')}.`
      : '',
    'Do not repeat the exercise itself.',
    'Give "name" as the usual exercise name and "reason" as one short sentence in plain English (max 100 characters).',
  ]
    .filter(Boolean)
    .join('\n');
}

const alternativesSchema = Schema.object({
  properties: {
    alternatives: Schema.array({
      items: Schema.object({
        properties: { name: Schema.string(), reason: Schema.string() },
      }),
    }),
  },
});

export function parseAlternatives(text: string, exerciseName: string): Alternative[] {
  const data = JSON.parse(text) as { alternatives?: unknown };
  if (!Array.isArray(data.alternatives)) throw new Error('Unexpected alternatives shape');
  const same = exerciseName.trim().toLowerCase();
  const list = (data.alternatives as unknown[])
    .flatMap((item) => {
      const { name, reason } = (item ?? {}) as Record<string, unknown>;
      if (typeof name !== 'string' || typeof reason !== 'string') return [];
      const clean = name.trim().slice(0, 60);
      return clean && clean.toLowerCase() !== same
        ? [{ name: clean, reason: reason.trim().slice(0, 160) }]
        : [];
    })
    .slice(0, GYM.suggestion.alternatives);
  if (list.length === 0) throw new Error('No alternatives in the answer');
  return list;
}

const schema = Schema.object({
  properties: {
    weight: Schema.number(),
    reps: Schema.integer(),
    reason: Schema.string(),
  },
});

export function parseSuggestion(text: string): Suggestion {
  const data = JSON.parse(text) as Record<string, unknown>;
  const { weight, reps, reason } = data;
  if (typeof weight !== 'number' || typeof reps !== 'number' || typeof reason !== 'string') {
    throw new Error('Unexpected suggestion shape');
  }
  if (weight < 0 || reps < 0 || weight > GYM.maxWeightKg || reps > GYM.maxReps) {
    throw new Error('Suggestion out of range');
  }
  return { weight, reps: Math.round(reps), reason: reason.slice(0, 160) };
}

/** Gemini through Firebase AI Logic. The API key stays server-side with Firebase. */
export function createGeminiSuggester(): Suggester {
  const app = firebaseApp();
  ensureAppCheck(app);
  // Limited-use tokens: each one is good for a single request (replay protection).
  const ai = getAI(app, { backend: new GoogleAIBackend(), useLimitedUseAppCheckTokens: true });
  // One model per schema: the main one first, then the lighter fallback.
  const modelsFor = (responseSchema: typeof schema) =>
    [GYM.suggestion.model, GYM.suggestion.fallbackModel].map((model) =>
      getGenerativeModel(ai, {
        model,
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema,
          maxOutputTokens: GYM.suggestion.maxOutputTokens,
          temperature: 0.2,
        },
      }),
    );
  const loadModels = modelsFor(schema);
  const alternativeModels = modelsFor(alternativesSchema);
  const ask = <T>(
    models: typeof loadModels,
    prompt: string,
    parse: (text: string) => T,
  ): Promise<T> =>
    withFallback(
      models.map((model) => async (timeoutMs) => {
        // The SDK aborts the fetch itself, so a slow model does not keep a request open.
        const result = await model.generateContent(prompt, { timeout: timeoutMs });
        return parse(result.response.text());
      }),
      { totalMs: GYM.suggestion.timeoutMs, attemptMs: GYM.suggestion.attemptTimeoutMs },
    );
  return {
    suggest: (input) => ask(loadModels, buildPrompt(input), parseSuggestion),
    alternatives: (input) =>
      ask(alternativeModels, buildAlternativesPrompt(input), (text) =>
        parseAlternatives(text, input.exerciseName),
      ),
  };
}

/**
 * Runs the attempts in order and returns the first success. A failure, or an
 * attempt that takes longer than `attemptMs`, moves on to the next one. The
 * last attempt gets whatever is left of `totalMs`.
 */
export async function withFallback<T>(
  attempts: readonly ((timeoutMs: number) => Promise<T>)[],
  { totalMs, attemptMs }: { totalMs: number; attemptMs: number },
): Promise<T> {
  const deadline = Date.now() + totalMs;
  let lastError: unknown = new Error('No model to ask');
  for (const [i, attempt] of attempts.entries()) {
    const left = deadline - Date.now();
    if (left <= 0) break;
    const budget = i < attempts.length - 1 ? Math.min(attemptMs, left) : left;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        attempt(budget),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('Suggestion timed out')), budget);
        }),
      ]);
    } catch (error) {
      if (i < attempts.length - 1) console.warn('AI model failed; trying the next one', error);
      lastError = error;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
}
