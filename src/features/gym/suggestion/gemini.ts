import { getAI, getGenerativeModel, GoogleAIBackend, Schema } from 'firebase/ai';
import { GYM } from '../../../config/gym';
import { ensureAppCheck } from '../../../lib/appCheck';
import { firebaseApp } from '../../../lib/firebase';
import type { Suggester, Suggestion, SuggestionInput } from './types';

/** Prompt sent to the model. Only training data for this exercise; nothing personal. */
export function buildPrompt(input: SuggestionInput): string {
  const unit = input.kind === 'time' ? 'seconds' : 'reps';
  const sessions = input.history.length
    ? input.history
        .map(
          (sets, i) =>
            `Session ${i + 1}: ` +
            sets
              .map((s) => (input.kind === 'time' ? `${s.reps} s` : `${s.weight} kg × ${s.reps}`))
              .join(', '),
        )
        .join('\n')
    : 'No previous sessions.';
  return [
    'You are a strength coach. Suggest the load for the next session of one exercise.',
    `Goal: ${GYM.suggestion.goal}`,
    `Exercise: ${input.exerciseName} (${input.kind === 'time' ? 'timed hold' : 'weighted'}).`,
    `Target: ${input.targetSets} sets of ${input.target} ${unit}.`,
    `Recent sessions, oldest first:\n${sessions}`,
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
  const model = getGenerativeModel(ai, {
    model: GYM.suggestion.model,
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: schema,
      maxOutputTokens: GYM.suggestion.maxOutputTokens,
      temperature: 0.2,
    },
  });
  return {
    async suggest(input) {
      const result = await Promise.race([
        model.generateContent(buildPrompt(input)),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Suggestion timed out')), GYM.suggestion.timeoutMs),
        ),
      ]);
      return parseSuggestion(result.response.text());
    },
  };
}
