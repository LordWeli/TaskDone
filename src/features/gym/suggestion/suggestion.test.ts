import { buildPrompt, parseSuggestion } from './gemini';
import { localSuggestion } from './local';
import type { SuggestionInput } from './types';

vi.mock('../../../lib/firebase', () => ({ firebaseApp: () => ({}) }));

const s = (weight: number, reps: number) => ({ weight, reps });
const input = (
  history: SuggestionInput['history'],
  over: Partial<SuggestionInput> = {},
): SuggestionInput => ({
  exerciseName: 'Overhead press',
  kind: 'weight',
  targetSets: 3,
  target: 8,
  history,
  ...over,
});

describe('localSuggestion (double progression)', () => {
  it('adds one step when every set hit the target', () => {
    expect(localSuggestion(input([[s(20, 8), s(20, 8), s(20, 9)]]))).toMatchObject({
      weight: 22.5,
      reps: 8,
    });
  });

  it('holds the weight when a set fell short', () => {
    const r = localSuggestion(input([[s(20, 8), s(20, 8), s(20, 7)]]));
    expect(r).toMatchObject({ weight: 20, reps: 8 });
    expect(r.reason).toMatch(/Hold 20 kg/);
  });

  it('holds when fewer sets than the target were logged', () => {
    expect(localSuggestion(input([[s(20, 8), s(20, 8)]]))).toMatchObject({ weight: 20 });
  });

  it('uses only the last session', () => {
    expect(localSuggestion(input([[s(10, 2)], [s(20, 8), s(20, 8), s(20, 8)]])).weight).toBe(22.5);
  });

  it('with no history, asks for a manageable weight', () => {
    expect(localSuggestion(input([]))).toMatchObject({ weight: 0, reps: 8 });
  });

  it('progresses time holds by 5 s', () => {
    const t = (h: SuggestionInput['history']) =>
      localSuggestion(input(h, { kind: 'time', target: 45 }));
    expect(t([[s(0, 45), s(0, 50), s(0, 45)]])).toMatchObject({ weight: 0, reps: 55 });
    expect(t([[s(0, 45), s(0, 30), s(0, 45)]])).toMatchObject({ reps: 45 });
  });
});

describe('Gemini boundary', () => {
  it('prompt carries only the exercise, target, history and goal', () => {
    const prompt = buildPrompt(input([[s(20, 8), s(20, 7)]]));
    expect(prompt).toContain('Overhead press');
    expect(prompt).toContain('3 sets of 8 reps');
    expect(prompt).toContain('Session 1: 20 kg × 8, 20 kg × 7');
  });

  it('parses the fixed JSON schema and rejects anything else', () => {
    expect(parseSuggestion('{"weight":22.5,"reps":8,"reason":"Add a step."}')).toEqual({
      weight: 22.5,
      reps: 8,
      reason: 'Add a step.',
    });
    expect(() => parseSuggestion('{"weight":"heavy"}')).toThrow();
    expect(() => parseSuggestion('{"weight":-5,"reps":8,"reason":"x"}')).toThrow();
    expect(() => parseSuggestion('not json')).toThrow();
  });
});
