import { getAI, getGenerativeModel, GoogleAIBackend, Schema } from 'firebase/ai';
import { GYM } from '../../../config/gym';
import { ensureAppCheck } from '../../../lib/appCheck';
import { firebaseApp } from '../../../lib/firebase';
import type { SetLog } from '../model';
import type { Suggester, Suggestion, SuggestionInput } from './types';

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
  const generationConfig = {
    responseMimeType: 'application/json',
    responseSchema: schema,
    maxOutputTokens: GYM.suggestion.maxOutputTokens,
    temperature: 0.2,
  };
  const models = [GYM.suggestion.model, GYM.suggestion.fallbackModel].map((model) =>
    getGenerativeModel(ai, { model, generationConfig }),
  );
  return {
    async suggest(input) {
      const prompt = buildPrompt(input);
      return withFallback(
        models.map((model) => async (timeoutMs) => {
          // The SDK aborts the fetch itself, so a slow model does not keep a request open.
          const result = await model.generateContent(prompt, { timeout: timeoutMs });
          return parseSuggestion(result.response.text());
        }),
        { totalMs: GYM.suggestion.timeoutMs, attemptMs: GYM.suggestion.attemptTimeoutMs },
      );
    },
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
