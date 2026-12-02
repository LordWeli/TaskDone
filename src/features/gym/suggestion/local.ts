import { GYM } from '../../../config/gym';
import { formatKg } from '../model';
import type { Suggestion, SuggestionInput } from './types';

/**
 * Double progression. If every set of the last session hit the target at the
 * working weight, add one step; otherwise hold the weight until it does.
 */
export function localSuggestion(input: SuggestionInput): Suggestion {
  const last = input.history.at(-1);
  const { target, targetSets } = input;

  if (input.kind === 'time') {
    if (!last?.length) {
      return { weight: 0, reps: target, reason: `No history yet. Aim for ${target} s per set.` };
    }
    const best = Math.max(...last.map((s) => s.reps));
    const allHit = last.length >= targetSets && last.every((s) => s.reps >= target);
    const base = Math.max(best, target);
    return allHit
      ? {
          weight: 0,
          reps: base + GYM.timeStepS,
          reason: `Every set reached ${target} s last time. Add ${GYM.timeStepS} s.`,
        }
      : {
          weight: 0,
          reps: target,
          reason: `Hold ${target} s until every set reaches it.`,
        };
  }

  if (!last?.length) {
    return {
      weight: 0,
      reps: target,
      reason: `No history yet. Pick a weight you can lift for ${target} clean reps.`,
    };
  }
  const working = Math.max(...last.map((s) => s.weight));
  const atWorking = last.filter((s) => s.weight === working);
  const allHit =
    last.length >= targetSets && last.every((s) => s.weight >= working && s.reps >= target);

  if (allHit) {
    const next = working + GYM.weightStepKg;
    return {
      weight: next,
      reps: target,
      reason: `Every set hit ${target} reps at ${formatKg(working)} kg. Add ${formatKg(GYM.weightStepKg)} kg.`,
    };
  }
  const missing = targetSets - atWorking.filter((s) => s.reps >= target).length;
  return {
    weight: working,
    reps: target,
    reason:
      missing > 0
        ? `Hold ${formatKg(working)} kg until all ${targetSets} sets reach ${target} reps.`
        : `Hold ${formatKg(working)} kg for one more session.`,
  };
}
