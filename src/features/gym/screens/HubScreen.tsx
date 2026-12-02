import { useEffect, useMemo, useState } from 'react';
import { Link } from '../../../app/Link';
import { DumbbellIcon, ListIcon, PlayIcon, TrendIcon } from '../../../app/icons';
import { GYM } from '../../../config/gym';
import { useToday } from '../../../lib/useToday';
import { count } from '../../../lib/plural';
import { finishedSessions, setCount, suggestedWorkout } from '../planning';
import { Sparkline } from '../ui/charts';
import { NavCard, Pills } from '../ui/parts';
import { EXERCISES, SETS, useGymActions, useGymData } from '../useGym';

const dateFormat = new Intl.DateTimeFormat('en', {
  weekday: 'long',
  month: 'short',
  day: 'numeric',
});

export function HubScreen() {
  const { workouts, sessions, open, loaded } = useGymData();
  const { closeStale, startWorkout } = useGymActions();
  const day = useToday();
  const [chosenId, setChosenId] = useState<string | null>(null);

  // A session left open on an earlier day is closed when the hub opens.
  useEffect(() => {
    if (loaded) closeStale();
  }, [loaded, day, closeStale]);

  const suggested = suggestedWorkout(workouts, sessions);
  const chosen = workouts.find((w) => w.id === chosenId) ?? suggested;

  const volumes = useMemo(
    () =>
      finishedSessions(sessions)
        .slice(-GYM.sparkPoints)
        .map((s) =>
          s.entries.reduce((sum, e) => sum + e.sets.reduce((v, x) => v + x.weight * x.reps, 0), 0),
        ),
    [sessions],
  );

  const letters = workouts.map((w) => w.letter).join(' · ');

  return (
    <main className="gym-screen gym-hub">
      <header className="gym-hub__header">
        <p className="gym-hub__date">{dateFormat.format(new Date())}</p>
        <h1 className="gym-hub__title">GymWork</h1>
      </header>

      <section className="hero-card" aria-labelledby="hero-title">
        {open ? (
          <>
            <p className="hero-card__eyebrow">Workout in progress</p>
            <div key="open" className="hero-card__swap">
              <h2 id="hero-title" className="hero-card__title">
                {open.workoutName}
              </h2>
              <p className="hero-card__summary">
                {setCount(open) === 0
                  ? 'No sets logged yet'
                  : `${count(setCount(open), SETS)} logged`}
              </p>
            </div>
            <Link
              className="hero-card__start"
              to={{ module: 'gym', screen: 'session', sessionId: open.id }}
            >
              <PlayIcon />
              Resume workout
            </Link>
          </>
        ) : chosen ? (
          <>
            <p className="hero-card__eyebrow">Workout today</p>
            <Pills
              label="Choose workout"
              tone="brand"
              options={workouts.map((w) => ({ id: w.id, label: w.letter, name: w.name }))}
              selected={[chosen.id]}
              onToggle={setChosenId}
            />
            <p className="hero-card__hint">
              {chosen.id === suggested?.id
                ? workouts.length > 1
                  ? `${chosen.letter} is up next. Tap another letter to do a different workout today.`
                  : 'Your only workout. Add more splits in Workouts.'
                : `${suggested?.letter} was up next. Any workout counts.`}
            </p>
            <div key={chosen.id} className="hero-card__swap">
              <h2 id="hero-title" className="hero-card__title">
                Workout {chosen.letter}
              </h2>
              <p className="hero-card__summary">
                {chosen.name !== `Workout ${chosen.letter}` && `${chosen.name} · `}
                {count(chosen.items.length, EXERCISES)}
              </p>
            </div>
            <button type="button" className="hero-card__start" onClick={() => startWorkout(chosen)}>
              <PlayIcon />
              Start Workout {chosen.letter}
            </button>
          </>
        ) : (
          <>
            <p className="hero-card__eyebrow">Get started</p>
            <h2 id="hero-title" className="hero-card__title">
              Set up your first workout
            </h2>
            <p className="hero-card__summary">
              Add your exercises, then group them into splits like A, B and C.
            </p>
            <Link className="hero-card__start" to={{ module: 'gym', screen: 'workouts' }}>
              Create Workout A
            </Link>
          </>
        )}
      </section>

      <nav className="gym-hub__links" aria-label="GymWork">
        <NavCard
          to={{ module: 'gym', screen: 'evolution' }}
          icon={<TrendIcon />}
          title="Evolution"
          subtitle="See your loads grow over time"
          trailing={
            volumes.length > 1 ? <Sparkline values={volumes} width={64} height={28} /> : undefined
          }
        />
        <NavCard
          to={{ module: 'gym', screen: 'workouts' }}
          icon={<ListIcon />}
          title="Workouts"
          subtitle={workouts.length ? `${letters} · edit or add a split` : 'Create your splits'}
        />
        <NavCard
          to={{ module: 'gym', screen: 'exercises' }}
          icon={<DumbbellIcon />}
          title="Exercises"
          subtitle="Edit exercises and video links"
        />
      </nav>
    </main>
  );
}
