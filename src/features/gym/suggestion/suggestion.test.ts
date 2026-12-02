import {
  buildAlternativesPrompt,
  buildPrompt,
  parseAlternatives,
  parseSuggestion,
  withFallback,
} from './gemini';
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
  today: [],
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
    expect(prompt).toContain('for the next session');
    expect(prompt).not.toContain('today');
  });

  it("includes today's sets and asks for the remaining sets when a workout is in progress", () => {
    const prompt = buildPrompt(input([], { today: [s(40, 12), s(40, 10)] }));
    expect(prompt).toContain("remaining sets of today's session");
    expect(prompt).toContain('No previous sessions.');
    expect(prompt).toContain('Sets done today so far: 40 kg × 12, 40 kg × 10');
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

describe('withFallback', () => {
  const limits = { totalMs: 1000, attemptMs: 400 };
  beforeEach(() => vi.spyOn(console, 'warn').mockImplementation(() => {}));
  afterEach(() => vi.useRealTimers());

  it('uses the first model when it answers', async () => {
    const second = vi.fn(() => Promise.resolve('lite'));
    await expect(withFallback([() => Promise.resolve('main'), second], limits)).resolves.toBe(
      'main',
    );
    expect(second).not.toHaveBeenCalled();
  });

  it('asks the next model when one fails', async () => {
    const overloaded = () => Promise.reject(new Error('500 high demand'));
    await expect(withFallback([overloaded, () => Promise.resolve('lite')], limits)).resolves.toBe(
      'lite',
    );
  });

  it('throws the last error when every model fails', async () => {
    await expect(
      withFallback(
        [() => Promise.reject(new Error('a')), () => Promise.reject(new Error('b'))],
        limits,
      ),
    ).rejects.toThrow('b');
  });

  it('gives up on a hanging model after its share and asks the next with the rest', async () => {
    vi.useFakeTimers();
    const first = vi.fn(() => new Promise<string>(() => {}));
    const second = vi.fn(() => Promise.resolve('lite'));
    const run = withFallback([first, second], limits);
    expect(first).toHaveBeenCalledWith(400);
    await vi.advanceTimersByTimeAsync(400);
    await expect(run).resolves.toBe('lite');
    expect(second).toHaveBeenCalledWith(600);
  });

  it('stops at the total timeout', async () => {
    vi.useFakeTimers();
    const hang = () => new Promise<string>(() => {});
    const run = withFallback([hang, hang], limits);
    const check = expect(run).rejects.toThrow('Suggestion timed out');
    await vi.advanceTimersByTimeAsync(1000);
    await check;
  });
});

describe('alternatives boundary', () => {
  it('prompt carries the exercise, its muscle group and known names', () => {
    const prompt = buildAlternativesPrompt({
      exerciseName: 'Machine chest press',
      muscleGroup: 'Chest',
      kind: 'weight',
      known: ['Bench press', 'Push-up'],
    });
    expect(prompt).toContain('Machine chest press (Chest)');
    expect(prompt).toContain(
      'Prefer these exercises the person already does when they fit: Bench press, Push-up.',
    );
  });

  it('leaves out the known line when there are none', () => {
    const prompt = buildAlternativesPrompt({
      exerciseName: 'Plank',
      muscleGroup: '',
      kind: 'time',
      known: [],
    });
    expect(prompt).toContain('Exercise: Plank, a timed hold.');
    expect(prompt).not.toContain('already does');
  });

  it('parses the list, drops bad items and the exercise itself, caps the count', () => {
    const text = JSON.stringify({
      alternatives: [
        { name: ' Bench press ', reason: 'Same push.' },
        { name: 'machine chest press', reason: 'Itself.' },
        { name: 42, reason: 'Bad.' },
        { name: 'Push-up', reason: 'No equipment.' },
        { name: 'Dips', reason: 'Bodyweight.' },
        { name: 'Cable fly', reason: 'Fourth.' },
      ],
    });
    expect(parseAlternatives(text, 'Machine chest press')).toEqual([
      { name: 'Bench press', reason: 'Same push.' },
      { name: 'Push-up', reason: 'No equipment.' },
      { name: 'Dips', reason: 'Bodyweight.' },
    ]);
  });

  it('rejects an answer with no usable alternative', () => {
    expect(() => parseAlternatives('{"alternatives":[]}', 'X')).toThrow();
    expect(() => parseAlternatives('{"weight":1}', 'X')).toThrow();
  });
});
