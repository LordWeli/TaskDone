import { useState } from 'react';
import { Link } from '../../../app/Link';
import { count } from '../../../lib/plural';
import {
  formatGain,
  formatMetric,
  history,
  METRIC_LABEL,
  metricsFor,
  summarize,
  type Metric,
} from '../evolution';
import { LineChart } from '../ui/charts';
import { EmptyState, ScreenHeader } from '../ui/parts';
import { useGymData } from '../useGym';

const shortDate = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' });
const longDate = new Intl.DateTimeFormat('en', {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
});
const dayDate = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1, 12);
};

const CAPTION: Record<Metric, string> = {
  top: 'kg · best set of each session',
  volume: 'kg · weight × reps, summed per session',
  e1rm: 'kg · estimated one-rep max (Epley)',
  time: 'seconds · longest set of each session',
};

export function EvolutionDetailScreen({ exerciseId }: { exerciseId: string }) {
  const { exerciseById, workouts, sessions, loaded } = useGymData();
  const exercise = exerciseById.get(exerciseId);
  const metrics = metricsFor(exercise?.kind ?? 'weight');
  const [metric, setMetric] = useState<Metric>(metrics[0] ?? 'top');
  const [active, setActive] = useState<number | null>(null);
  const parent = { module: 'gym', screen: 'evolution' } as const;

  if (!exercise) {
    return (
      <div className="gym-screen">
        <ScreenHeader title="Evolution" parent={parent} />
        <main className="gym-screen__main">
          {loaded && (
            <EmptyState
              title="Exercise not found"
              body="It may have been removed on another device."
            />
          )}
        </main>
      </div>
    );
  }

  const shown = metrics.includes(metric) ? metric : (metrics[0] ?? 'top');
  const points = history(sessions, exercise.id, shown);
  const summary = summarize(points);
  const letters = workouts
    .filter((w) => w.items.some((i) => i.exerciseId === exercise.id))
    .map((w) => w.letter);
  const fmt = (v: number) => formatMetric(v, shown);
  const focus = active !== null ? points[active] : undefined;

  const description = summary
    ? `Line chart of ${METRIC_LABEL[shown].toLowerCase()} per session: ${fmt(summary.start)} on ${shortDate.format(dayDate(points[0]?.day ?? ''))}, ${fmt(summary.now)} now, personal record ${fmt(summary.pr)}.`
    : '';

  return (
    <div className="gym-screen">
      <ScreenHeader
        title={exercise.name}
        subtitle={[exercise.muscleGroup, letters.length ? `Workout ${letters.join(', ')}` : '']
          .filter(Boolean)
          .join(' · ')}
        parent={parent}
        action={
          <Link
            className="secondary-button secondary-button--small"
            to={{ module: 'gym', screen: 'exercise', exerciseId: exercise.id }}
          >
            Edit
          </Link>
        }
      />
      <main className="gym-screen__main">
        {metrics.length > 1 && (
          <div role="group" aria-label="Chart metric" className="segmented segmented--buttons">
            {metrics.map((m) => (
              <button
                key={m}
                type="button"
                className="segmented__button"
                aria-pressed={m === shown}
                onClick={() => {
                  setMetric(m);
                  setActive(null);
                }}
              >
                {METRIC_LABEL[m]}
              </button>
            ))}
          </div>
        )}

        {summary ? (
          <>
            <section className="chart-card" aria-label={`${METRIC_LABEL[shown]} per session`}>
              <p className="chart-card__readout" aria-live="polite">
                {focus ? (
                  <>
                    <strong>{fmt(focus.value)}</strong> · {longDate.format(dayDate(focus.day))}
                  </>
                ) : (
                  <>Drag across the chart to read each session</>
                )}
              </p>
              <div key={shown} className="chart-card__chart">
                <LineChart
                  points={points.map((p) => ({
                    label: shortDate.format(dayDate(p.day)),
                    value: p.value,
                  }))}
                  prIndex={summary.prIndex}
                  format={fmt}
                  description={description}
                  onSelect={setActive}
                />
              </div>
              <p className="chart-card__caption">{CAPTION[shown]}</p>
            </section>
            <dl className="tiles">
              <div className="tile">
                <dt>Start</dt>
                <dd>{fmt(summary.start)}</dd>
              </div>
              <div className="tile">
                <dt>Now</dt>
                <dd>{fmt(summary.now)}</dd>
              </div>
              <div className="tile tile--gain">
                <dt>Gain</dt>
                <dd>{formatGain(summary.gain, shown)}</dd>
              </div>
            </dl>
            <p className="gym-note gym-note--center">
              {count(points.length, { one: 'session', other: 'sessions' })}. Record:{' '}
              {fmt(summary.pr)}.
            </p>
          </>
        ) : (
          <EmptyState
            title="No sessions yet"
            body={`Log ${exercise.name} in a workout and finish it to start the chart.`}
          />
        )}
      </main>
    </div>
  );
}
