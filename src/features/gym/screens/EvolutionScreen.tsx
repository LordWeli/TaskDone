import { useState } from 'react';
import { Link } from '../../../app/Link';
import { GYM } from '../../../config/gym';
import { evolutionRows, formatGain, formatMetric } from '../evolution';
import { Sparkline } from '../ui/charts';
import { EmptyState, Pills, ScreenHeader } from '../ui/parts';
import { useGymData } from '../useGym';

export function EvolutionScreen() {
  const { exercises, workouts, sessions } = useGymData();
  const [filter, setFilter] = useState<string>('all');
  const rows = evolutionRows(exercises, workouts, sessions, filter);
  const anyHistory = rows.some((r) => r.points.length > 0);

  return (
    <div className="gym-screen">
      <ScreenHeader title="Evolution" parent={{ module: 'gym', screen: 'hub' }} />
      <main className="gym-screen__main">
        {workouts.length > 0 && (
          <Pills
            label="Workout filter"
            options={[
              { id: 'all', label: 'All' },
              ...workouts.map((w) => ({ id: w.id, label: w.letter, name: w.name })),
            ]}
            selected={[filter]}
            onToggle={setFilter}
          />
        )}
        {rows.length === 0 ? (
          <EmptyState
            title={filter === 'all' ? 'Nothing to chart yet' : 'No exercises in this workout'}
            body={
              filter === 'all'
                ? 'Finish a workout and your loads show up here, one line per exercise.'
                : 'Add exercises to this workout to follow them here.'
            }
          />
        ) : (
          <>
            <ul className="card-list" aria-label="Exercises">
              {rows.map(({ exercise, metric, points, summary }) => (
                <li key={exercise.id}>
                  <Link
                    className="evo-row"
                    to={{ module: 'gym', screen: 'evolutionDetail', exerciseId: exercise.id }}
                  >
                    <span className="evo-row__text">
                      <span className="evo-row__name">{exercise.name}</span>
                      <span className="evo-row__meta">
                        {[exercise.muscleGroup, exercise.archived ? 'Archived' : '']
                          .filter(Boolean)
                          .join(' · ') || (exercise.kind === 'time' ? 'Timed' : 'Weighted')}
                      </span>
                    </span>
                    <Sparkline values={points.slice(-GYM.sparkPoints).map((p) => p.value)} />
                    <span className="evo-row__numbers">
                      {summary ? (
                        <>
                          <span className="evo-row__now">{formatMetric(summary.now, metric)}</span>
                          <span className="evo-row__gain">
                            <span className="visually-hidden">Change since first workout: </span>
                            {formatGain(summary.gain, metric)}
                          </span>
                        </>
                      ) : (
                        <span className="evo-row__none">Not logged yet</span>
                      )}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            {anyHistory && (
              <p className="gym-note gym-note--center">Change since your first workout</p>
            )}
          </>
        )}
      </main>
    </div>
  );
}
