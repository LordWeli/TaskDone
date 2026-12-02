import { useState } from 'react';
import { count } from '../../../lib/plural';
import { EXERCISES } from '../useGym';
import { formatTarget, type Session, type Workout } from '../model';
import type { PlanRow } from '../planning';
import { Sheet } from '../ui/Sheet';
import { StateMark } from '../ui/parts';

/** Bottom sheet: every exercise of the workout with its state; pick any, in any order. */
export function ExercisePicker({
  open,
  onClose,
  session,
  workout,
  workouts,
  rows,
  onPick,
  onSwitch,
  onFinish,
}: {
  open: boolean;
  onClose: () => void;
  session: Session;
  workout: Workout | undefined;
  workouts: readonly Workout[];
  rows: readonly PlanRow[];
  onPick: (exerciseId: string) => void;
  onSwitch: (workout: Workout) => void;
  onFinish: () => void;
}) {
  const [switching, setSwitching] = useState(false);
  const done = rows.filter((r) => r.state === 'done').length;
  const close = () => {
    setSwitching(false);
    onClose();
  };

  if (switching) {
    return (
      <Sheet
        open={open}
        onClose={close}
        title="Switch workout"
        description="Sets you already logged keep counting toward your evolution."
        footer={
          <button type="button" className="secondary-button" onClick={() => setSwitching(false)}>
            Back to exercises
          </button>
        }
      >
        <ul className="sheet-list">
          {workouts.map((w) => (
            <li key={w.id}>
              <button
                type="button"
                className="sheet-row"
                aria-current={w.id === session.workoutId ? 'true' : undefined}
                onClick={() => {
                  if (w.id !== session.workoutId) onSwitch(w);
                  setSwitching(false);
                }}
              >
                <span className="letter-badge" aria-hidden="true">
                  {w.letter}
                </span>
                <span className="sheet-row__name">{w.name}</span>
                <span className="sheet-row__meta">
                  {w.id === session.workoutId ? 'Current' : count(w.items.length, EXERCISES)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Sheet>
    );
  }

  return (
    <Sheet
      open={open}
      onClose={close}
      title="All exercises"
      description={`${workout ? `Workout ${workout.letter}` : session.workoutName} · ${done} of ${rows.length} done. Tap any exercise to start it, in any order.`}
      footer={
        <div className="sheet-footer-grid">
          <button type="button" className="secondary-button" onClick={() => setSwitching(true)}>
            Switch workout
          </button>
          <button type="button" className="primary-button" onClick={onFinish}>
            Finish workout
          </button>
        </div>
      }
    >
      <ul className="sheet-list">
        {rows.map((r) => {
          const logged = r.entry?.sets.length ?? 0;
          const meta =
            r.state === 'done'
              ? 'Done'
              : logged > 0
                ? `${logged} of ${r.item?.sets ?? logged} sets`
                : r.item
                  ? formatTarget(r.item, r.exercise.kind)
                  : 'Not started';
          return (
            <li key={r.exercise.id}>
              <button
                type="button"
                className={`sheet-row sheet-row--${r.state}`}
                aria-current={r.state === 'current' ? 'step' : undefined}
                onClick={() => onPick(r.exercise.id)}
              >
                <StateMark state={r.state} />
                <span className="sheet-row__name">
                  {r.exercise.name}
                  <span className="visually-hidden">
                    {r.state === 'done' ? ', done' : r.state === 'current' ? ', current' : ''}
                  </span>
                </span>
                <span className="sheet-row__meta">{meta}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}
