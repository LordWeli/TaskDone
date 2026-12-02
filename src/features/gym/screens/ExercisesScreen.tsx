import { useDeferredValue, useState } from 'react';
import { Link } from '../../../app/Link';
import { PlusIcon, SearchIcon } from '../../../app/icons';
import { EmptyState, NavCard, ScreenHeader } from '../ui/parts';
import { useGymData } from '../useGym';

export function ExercisesScreen() {
  const { activeExercises, workouts } = useGymData();
  const [query, setQuery] = useState('');
  const deferred = useDeferredValue(query.trim().toLowerCase());
  const shown = deferred
    ? activeExercises.filter(
        (e) =>
          e.name.toLowerCase().includes(deferred) || e.muscleGroup.toLowerCase().includes(deferred),
      )
    : activeExercises;

  const usedIn = (id: string) =>
    workouts.filter((w) => w.items.some((i) => i.exerciseId === id)).map((w) => w.letter);

  return (
    <div className="gym-screen">
      <ScreenHeader title="Exercises" parent={{ module: 'gym', screen: 'hub' }} />
      <main className="gym-screen__main">
        {activeExercises.length > 0 && (
          <label className="search-field">
            <SearchIcon size={20} className="search-field__icon" />
            <span className="visually-hidden">Search exercises</span>
            <input
              type="search"
              value={query}
              placeholder="Squat, back, row…"
              autoComplete="off"
              enterKeyHint="search"
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        )}

        {activeExercises.length === 0 ? (
          <EmptyState
            title="No exercises yet"
            body="Add the exercises you train, with a link to a form video if you like."
          />
        ) : shown.length === 0 ? (
          <EmptyState
            title={`No exercises match “${query.trim()}”`}
            body="Try another name or muscle group."
            action={
              <button type="button" className="text-button" onClick={() => setQuery('')}>
                Clear search
              </button>
            }
          />
        ) : (
          <ul className="card-list" aria-label="Exercises">
            {shown.map((e) => {
              const letters = usedIn(e.id);
              const meta = [
                e.muscleGroup,
                letters.length ? `In ${letters.join(', ')}` : 'Not in a workout',
              ]
                .filter(Boolean)
                .join(' · ');
              return (
                <li key={e.id}>
                  <NavCard
                    to={{ module: 'gym', screen: 'exercise', exerciseId: e.id }}
                    title={e.name}
                    subtitle={meta}
                  />
                </li>
              );
            })}
          </ul>
        )}

        <Link
          className="dashed-button"
          to={{ module: 'gym', screen: 'exercise', exerciseId: 'new' }}
        >
          <PlusIcon size={18} />
          Add exercise
        </Link>
      </main>
    </div>
  );
}
