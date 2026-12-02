import { formatClock, restElapsed, type Rest } from '../rest';

/** Time since the last set, docked above "All exercises". */
export function RestBar({ rest, now, onStop }: { rest: Rest; now: number; onStop: () => void }) {
  const clock = formatClock(restElapsed(rest, now));
  return (
    <section className="rest-bar" aria-label="Rest timer">
      <div className="rest-bar__info">
        <p className="rest-bar__eyebrow">Resting · {rest.exerciseName}</p>
        {/* Not read out every second; the hidden copy gives the value on demand. */}
        <p className="rest-bar__clock" aria-hidden="true">
          {clock}
        </p>
        <span className="visually-hidden">{clock} since the last set</span>
      </div>
      <button type="button" className="rest-bar__button rest-bar__button--strong" onClick={onStop}>
        Stop
      </button>
    </section>
  );
}
