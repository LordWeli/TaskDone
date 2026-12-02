import { GYM } from '../../../config/gym';
import { formatClock, restProgress, secondsLeft, type Rest } from '../rest';

/** Countdown between sets, docked above "All exercises". */
export function RestBar({
  rest,
  now,
  onAdjust,
  onStop,
}: {
  rest: Rest;
  now: number;
  onAdjust: (seconds: number) => void;
  onStop: () => void;
}) {
  const left = secondsLeft(rest, now);
  const over = left === 0;
  const step = GYM.rest.stepS;
  return (
    <section className={`rest-bar${over ? ' rest-bar--over' : ''}`} aria-label="Rest timer">
      <div className="rest-bar__info">
        <p className="rest-bar__eyebrow">{over ? 'Rest over' : `Rest · ${rest.exerciseName}`}</p>
        {/* Read out at start and end by the announcer, not every second. */}
        <p className="rest-bar__clock" aria-hidden={!over}>
          {over ? 'Next set' : formatClock(left)}
        </p>
        {!over && <span className="visually-hidden">{formatClock(left)} left</span>}
      </div>
      <div className="rest-bar__actions">
        {!over && (
          <button
            type="button"
            className="rest-bar__button"
            aria-label={`${step} seconds less`}
            onClick={() => onAdjust(-step)}
          >
            −{step}
          </button>
        )}
        <button
          type="button"
          className="rest-bar__button"
          aria-label={`${step} seconds more`}
          onClick={() => onAdjust(step)}
        >
          +{step}
        </button>
        <button
          type="button"
          className="rest-bar__button rest-bar__button--strong"
          onClick={onStop}
        >
          {over ? 'OK' : 'Skip'}
        </button>
      </div>
      <span
        className="rest-bar__progress"
        style={{ transform: `scaleX(${restProgress(rest, now)})` }}
        aria-hidden="true"
      />
    </section>
  );
}
