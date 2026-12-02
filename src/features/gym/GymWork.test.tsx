import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../app/App';
import { createMemoryStore } from '../tasks/localStore';
import { createMemoryGymStore } from './localStore';
import { emptyGymSnapshot } from './store';
import type { Suggester } from './suggestion/types';
import { exercise, s, session, workout } from './testData';

function seed() {
  return createMemoryGymStore({
    ...emptyGymSnapshot(),
    exercises: [
      exercise('press', {
        name: 'Overhead press',
        videoLinks: [{ label: 'Form', url: 'https://youtu.be/dQw4w9WgXcQ' }],
      }),
      exercise('row', { name: 'Seated row', restSeconds: 0 }),
      exercise('squat', { name: 'Squat' }),
    ],
    workouts: [
      workout('a', 'A', ['press', 'row'], { name: 'Upper body' }),
      workout('b', 'B', ['squat'], { name: 'Lower body' }),
    ],
    // Last finished was A, so B is up next.
    sessions: [session('old', 'a', 1, { press: [s(20, 8), s(20, 8), s(20, 7)] })],
  });
}

function setup(suggester?: () => Promise<Suggester>) {
  window.history.replaceState(null, '', '#/gym');
  const gymStore = seed();
  const user = userEvent.setup();
  render(
    <App store={createMemoryStore()} gymStore={gymStore} {...(suggester ? { suggester } : {})} />,
  );
  return { user, gymStore };
}

afterEach(() => window.history.replaceState(null, '', '#/'));

describe('module shell', () => {
  it('switches modules from the tab bar', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '#/');
    render(<App store={createMemoryStore()} gymStore={seed()} />);
    expect(screen.getByRole('textbox', { name: 'New task' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Modules' });
    expect(within(nav).getByRole('link', { name: 'Tasks' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await user.click(within(nav).getByRole('link', { name: 'GymWork' }));
    expect(screen.getByRole('heading', { level: 1, name: 'GymWork' })).toBeInTheDocument();
  });
});

describe('hub', () => {
  it('preselects the suggested workout and switches the card with the letters', async () => {
    const { user } = setup();
    const group = screen.getByRole('group', { name: 'Choose workout' });
    expect(within(group).getByRole('button', { name: 'B, Lower body' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Start Workout B' })).toBeInTheDocument();

    await user.click(within(group).getByRole('button', { name: 'A, Upper body' }));
    expect(screen.getByRole('heading', { name: 'Workout A' })).toBeInTheDocument();
    expect(screen.getByText(/Upper body · 2 exercises/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start Workout A' })).toBeInTheDocument();
  });
});

describe('focus mode', () => {
  async function startA(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole('button', { name: 'A, Upper body' }));
    await user.click(screen.getByRole('button', { name: 'Start Workout A' }));
  }

  it('prefills from last time, steps the weight and logs sets', async () => {
    const { user, gymStore } = setup();
    await startA(user);
    expect(screen.getByRole('heading', { level: 1, name: 'Overhead press' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Modules' })).not.toBeInTheDocument();

    const weight = screen.getByRole('textbox', { name: 'Weight (kg) in kilograms' });
    expect(weight).toHaveValue('20');
    expect(screen.getByText('Last time: 20 × 8, 8, 7')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Increase weight (kg)' }));
    expect(weight).toHaveValue('22.5');
    await user.click(screen.getByRole('button', { name: 'Log set 1' }));

    expect(
      screen.getByRole('button', { name: /Edit set 1: 22.5 kilograms, 8 reps/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Log set 2' })).toBeInTheDocument();
    const open = gymStore.getSnapshot().sessions.find((x) => x.finishedAt === null);
    expect(open?.entries[0]?.sets).toEqual([s(22.5, 8)]);
  });

  it('opens any exercise from the picker and marks it done by hand', async () => {
    const { user } = setup();
    await startA(user);
    await user.click(screen.getByRole('button', { name: /All exercises/ }));
    const sheet = screen.getByRole('dialog', { name: 'All exercises' });
    await user.click(within(sheet).getByRole('button', { name: /Seated row/ }));

    expect(screen.getByRole('heading', { level: 1, name: 'Seated row' })).toBeInTheDocument();
    const toggle = screen.getByRole('button', { name: 'Mark done' });
    await user.click(toggle);
    expect(screen.getByRole('button', { name: 'Done' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('progressbar', { name: 'Exercises done' })).toHaveAttribute(
      'aria-valuetext',
      '1 of 2 exercises done',
    );
  });

  it('finishes the workout and returns to the hub', async () => {
    const { user, gymStore } = setup();
    await startA(user);
    await user.click(screen.getByRole('button', { name: 'Log set 1' }));
    await user.click(screen.getByRole('button', { name: 'Finish' }));
    expect(screen.getByRole('heading', { level: 1, name: 'GymWork' })).toBeInTheDocument();
    expect(screen.getByText(/Upper body finished: 1 exercise, 1 set/)).toBeInTheDocument();
    expect(gymStore.getSnapshot().sessions.every((x) => x.finishedAt !== null)).toBe(true);
  });

  it('undo of finish does not reopen when another workout is in progress', async () => {
    const { user, gymStore } = setup();
    await startA(user);
    await user.click(screen.getByRole('button', { name: 'Log set 1' }));
    await user.click(screen.getByRole('button', { name: 'Finish' }));
    const undo = screen.getByRole('button', { name: 'Undo' });
    await user.click(screen.getByRole('button', { name: 'Start Workout B' }));
    await user.click(undo);
    const open = gymStore.getSnapshot().sessions.filter((x) => x.finishedAt === null);
    expect(open).toHaveLength(1);
    expect(open[0]?.workoutId).toBe('b');
  });

  it('shows the rule-based suggestion at once and the AI one when it arrives', async () => {
    let resolve: (v: { weight: number; reps: number; reason: string }) => void = () => {};
    const suggester: Suggester = {
      suggest: () => new Promise((r) => (resolve = r)),
      alternatives: vi.fn(),
    };
    const { user } = setup(() => Promise.resolve(suggester));
    await startA(user);
    await user.click(screen.getByRole('button', { name: 'Suggest' }));
    expect(await screen.findByText(/Rule-based suggestion · asking AI/)).toBeInTheDocument();
    expect(screen.getByText('Try 20 kg × 8 on every set')).toBeInTheDocument();

    await act(async () => resolve({ weight: 21, reps: 8, reason: 'Small jump.' }));
    expect(screen.getByText('Suggestion · AI')).toBeInTheDocument();
    expect(screen.getByText('Try 21 kg × 8 on every set')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Use these numbers' }));
    expect(screen.getByRole('textbox', { name: 'Weight (kg) in kilograms' })).toHaveValue('21');
  });

  it('does not ask the AI for an exercise with no history', async () => {
    const suggest = vi.fn();
    const { user } = setup(() => Promise.resolve({ suggest, alternatives: vi.fn() }));
    await startA(user);
    await user.click(screen.getByRole('button', { name: /All exercises/ }));
    const sheet = screen.getByRole('dialog', { name: 'All exercises' });
    await user.click(within(sheet).getByRole('button', { name: /Seated row/ }));
    await user.click(screen.getByRole('button', { name: 'Suggest' }));
    expect(await screen.findByText('Rule-based suggestion')).toBeInTheDocument();
    expect(suggest).not.toHaveBeenCalled();
  });

  it('asks the AI once a set is logged today, even with no earlier sessions', async () => {
    const suggest = vi.fn(() => new Promise<never>(() => {}));
    const { user } = setup(() => Promise.resolve({ suggest, alternatives: vi.fn() }));
    await startA(user);
    await user.click(screen.getByRole('button', { name: /All exercises/ }));
    const sheet = screen.getByRole('dialog', { name: 'All exercises' });
    await user.click(within(sheet).getByRole('button', { name: /Seated row/ }));
    await user.click(screen.getByRole('button', { name: 'Log set 1' }));
    await user.click(screen.getByRole('button', { name: 'Suggest' }));
    expect(await screen.findByText(/asking AI/)).toBeInTheDocument();
    expect(suggest).toHaveBeenCalledWith(
      expect.objectContaining({ history: [], today: [expect.any(Object)] }),
    );
  });

  it('keeps the rule-based suggestion when the AI fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { user } = setup(() =>
      Promise.resolve({
        suggest: () => Promise.reject(new Error('quota')),
        alternatives: vi.fn(),
      }),
    );
    await startA(user);
    await user.click(screen.getByRole('button', { name: 'Suggest' }));
    expect(await screen.findByText('Rule-based suggestion')).toBeInTheDocument();
    expect(screen.getByText(/AI is unavailable right now/)).toBeInTheDocument();
  });

  it('asks the AI for alternatives with no history and lists them', async () => {
    const alternatives = vi.fn(() =>
      Promise.resolve([
        { name: 'Dumbbell row', reason: 'Same pull, free weights.' },
        { name: 'Cable row', reason: 'Same angle on a cable.' },
      ]),
    );
    const { user } = setup(() => Promise.resolve({ suggest: vi.fn(), alternatives }));
    await startA(user);
    await user.click(screen.getByRole('button', { name: /All exercises/ }));
    const sheet = screen.getByRole('dialog', { name: 'All exercises' });
    await user.click(within(sheet).getByRole('button', { name: /Seated row/ }));
    await user.click(screen.getByRole('button', { name: 'Alternatives' }));

    expect(await screen.findByText('Dumbbell row')).toBeInTheDocument();
    expect(screen.getByText('Same angle on a cable.')).toBeInTheDocument();
    expect(screen.getByText('Alternatives · AI')).toBeInTheDocument();
    expect(alternatives).toHaveBeenCalledWith(
      expect.objectContaining({ exerciseName: 'Seated row', kind: 'weight' }),
    );
    await user.click(screen.getByRole('button', { name: 'Dismiss alternatives' }));
    expect(screen.queryByText('Dumbbell row')).not.toBeInTheDocument();
  });

  it('says so when the AI cannot give alternatives', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { user } = setup(() =>
      Promise.resolve({ suggest: vi.fn(), alternatives: () => Promise.reject(new Error('busy')) }),
    );
    await startA(user);
    await user.click(screen.getByRole('button', { name: 'Alternatives' }));
    expect(await screen.findByText(/AI is unavailable right now/)).toBeInTheDocument();
  });

  it('plays the form video inside the app', async () => {
    const { user } = setup();
    await startA(user);
    await user.click(screen.getByRole('button', { name: 'Form video' }));
    const sheet = screen.getByRole('dialog', { name: 'Form' });
    expect(within(sheet).getByTitle('Form')).toHaveAttribute(
      'src',
      expect.stringContaining('youtube-nocookie.com/embed/dQw4w9WgXcQ'),
    );
    expect(within(sheet).getByRole('link', { name: 'Open in YouTube' })).toHaveAttribute(
      'href',
      'https://youtu.be/dQw4w9WgXcQ',
    );
    await user.click(within(sheet).getByRole('button', { name: 'Close' }));
    expect(screen.queryByTitle('Form')).not.toBeInTheDocument();
  });

  it('starts the rest timer after a set and lets it be adjusted or skipped', async () => {
    const { user } = setup();
    await startA(user);
    await user.click(screen.getByRole('button', { name: 'Log set 1' }));
    const bar = screen.getByRole('region', { name: 'Rest timer' });
    expect(within(bar).getByText('Rest · Overhead press')).toBeInTheDocument();
    expect(within(bar).getByText('1:30 left')).toBeInTheDocument();

    await user.click(within(bar).getByRole('button', { name: '15 seconds more' }));
    expect(within(bar).getByText('1:45 left')).toBeInTheDocument();

    await user.click(within(bar).getByRole('button', { name: 'Skip' }));
    expect(screen.queryByRole('region', { name: 'Rest timer' })).not.toBeInTheDocument();
  });

  it('shows "Rest over" when the countdown ends', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { user } = setup();
      await startA(user);
      await user.click(screen.getByRole('button', { name: 'Log set 1' }));
      await act(async () => vi.advanceTimersByTimeAsync(91_000));
      expect(screen.getByText('Rest over')).toBeInTheDocument();
      await act(async () => vi.advanceTimersByTimeAsync(11_000));
      expect(screen.queryByRole('region', { name: 'Rest timer' })).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not start a timer for an exercise with rest off', async () => {
    const { user } = setup();
    await startA(user);
    await user.click(screen.getByRole('button', { name: /All exercises/ }));
    const sheet = screen.getByRole('dialog', { name: 'All exercises' });
    await user.click(within(sheet).getByRole('button', { name: /Seated row/ }));
    await user.click(screen.getByRole('button', { name: 'Log set 1' }));
    expect(screen.queryByRole('region', { name: 'Rest timer' })).not.toBeInTheDocument();
  });
});
