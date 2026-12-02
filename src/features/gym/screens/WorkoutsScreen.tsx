import {
  useEffect,
  useId,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import { useAnnounce } from '../../../app/feedback/Announcer';
import { Link } from '../../../app/Link';
import { CloseIcon, GripIcon, PlusIcon } from '../../../app/icons';
import { goBack, navigate } from '../../../app/router';
import { GYM } from '../../../config/gym';
import {
  clampSets,
  clampTarget,
  formatTarget,
  moveItem,
  type Exercise,
  type Workout,
  type WorkoutItem,
} from '../model';
import { Sheet } from '../ui/Sheet';
import { Stepper } from '../ui/Stepper';
import { EmptyState, Pills, ScreenHeader } from '../ui/parts';
import { useGymActions, useGymData } from '../useGym';

export function WorkoutsScreen({ workoutId }: { workoutId?: string | undefined }) {
  const { workouts, exerciseById, activeExercises, loaded } = useGymData();
  const actions = useGymActions();
  const workout = workouts.find((w) => w.id === workoutId) ?? workouts[0];
  const nameRef = useRef<HTMLInputElement>(null);
  // A new workout's name field takes focus once it renders.
  const focusName = useRef(false);

  useEffect(() => {
    if (focusName.current && workout) {
      focusName.current = false;
      nameRef.current?.focus();
      nameRef.current?.select();
    }
  }, [workout]);

  const select = (id: string) =>
    navigate({ module: 'gym', screen: 'workouts', workoutId: id }, { replace: true });
  const create = () => {
    const created = actions.createWorkout();
    if (created) {
      focusName.current = true;
      select(created.id);
    }
  };

  const header = (
    <ScreenHeader
      title="Workouts"
      parent={{ module: 'gym', screen: 'hub' }}
      action={
        workout && (
          <button
            type="button"
            className="text-button"
            onClick={() => goBack({ module: 'gym', screen: 'hub' })}
          >
            Done
          </button>
        )
      }
    />
  );

  if (!workout) {
    return (
      <div className="gym-screen">
        {header}
        <main className="gym-screen__main">
          {loaded && (
            <EmptyState
              title="No workouts yet"
              body="A workout is a split, like A for upper body and B for legs. Start with A."
              action={
                <button type="button" className="primary-button" onClick={create}>
                  Create Workout A
                </button>
              }
            />
          )}
        </main>
      </div>
    );
  }

  return (
    <div className="gym-screen">
      {header}
      <main className="gym-screen__main">
        <Pills
          label="Splits"
          options={workouts.map((w) => ({ id: w.id, label: w.letter, name: w.name }))}
          selected={[workout.id]}
          onToggle={select}
        >
          {workouts.length < 26 && (
            <button
              type="button"
              className="pill pill--add"
              aria-label="Add workout"
              onClick={create}
            >
              <PlusIcon size={18} />
            </button>
          )}
        </Pills>
        <WorkoutEditor
          key={workout.id}
          workout={workout}
          nameRef={nameRef}
          exerciseById={exerciseById}
          activeExercises={activeExercises}
          onDelete={() => {
            const next = workouts.find((w) => w.id !== workout.id);
            actions.deleteWorkout(workout);
            navigate(
              { module: 'gym', screen: 'workouts', ...(next ? { workoutId: next.id } : {}) },
              { replace: true },
            );
          }}
        />
      </main>
    </div>
  );
}

function WorkoutEditor({
  workout,
  nameRef,
  exerciseById,
  activeExercises,
  onDelete,
}: {
  workout: Workout;
  nameRef: RefObject<HTMLInputElement | null>;
  exerciseById: Map<string, Exercise>;
  activeExercises: readonly Exercise[];
  onDelete: () => void;
}) {
  const actions = useGymActions();
  const announce = useAnnounce();
  const nameId = useId();
  const hintId = useId();
  const [name, setName] = useState(workout.name);
  const [editing, setEditing] = useState<WorkoutItem | null>(null);
  const [adding, setAdding] = useState(false);

  const saveName = () => {
    const trimmed = name.trim().slice(0, GYM.limits.workoutName);
    if (!trimmed) setName(workout.name);
    else if (trimmed !== workout.name) actions.updateWorkout(workout, { name: trimmed });
  };

  const rows = workout.items
    .map((item) => ({ item, exercise: exerciseById.get(item.exerciseId) }))
    .filter((r): r is { item: WorkoutItem; exercise: Exercise } => r.exercise !== undefined);

  const move = (from: number, to: number) => {
    if (to < 0 || to >= workout.items.length || from === to) return;
    const items = moveItem(workout.items, from, to);
    actions.updateWorkout(workout, { items });
    const moved = exerciseById.get(items[to]?.exerciseId ?? '');
    if (moved) announce(`${moved.name} moved to position ${to + 1} of ${items.length}.`);
  };

  const available = activeExercises.filter(
    (e) => !workout.items.some((i) => i.exerciseId === e.id),
  );

  return (
    <>
      <div className="field">
        <label className="field__label" htmlFor={nameId}>
          Name
        </label>
        <input
          id={nameId}
          ref={nameRef}
          className="field__input"
          value={name}
          maxLength={GYM.limits.workoutName}
          autoComplete="off"
          onChange={(e) => setName(e.target.value)}
          onBlur={saveName}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
        />
      </div>

      <div className="section-heading">
        <h2 className="section-heading__title">Exercises</h2>
        <span className="section-heading__meta">Sets × reps per exercise</span>
      </div>
      <p id={hintId} className="visually-hidden">
        Drag the handle to reorder, or focus it and use the up and down arrow keys.
      </p>

      {rows.length === 0 ? (
        <p className="gym-note">No exercises in {workout.name} yet.</p>
      ) : (
        <ReorderList
          rows={rows}
          hintId={hintId}
          onMove={move}
          onEdit={setEditing}
          onRemove={(item, exercise) => actions.removeFromWorkout(workout, item, exercise.name)}
        />
      )}

      <button type="button" className="dashed-button" onClick={() => setAdding(true)}>
        <PlusIcon size={18} />
        Add exercise
      </button>
      <button type="button" className="danger-button" onClick={onDelete}>
        Delete Workout {workout.letter}
      </button>

      <TargetSheet
        item={editing}
        position={editing ? workout.items.indexOf(editing) : -1}
        count={workout.items.length}
        onMove={(from, to) => move(from, to)}
        exercise={editing ? exerciseById.get(editing.exerciseId) : undefined}
        onClose={() => setEditing(null)}
        onSave={(next) => {
          if (!editing) return;
          actions.updateWorkout(workout, {
            items: workout.items.map((i) => (i === editing ? next : i)),
          });
          setEditing(null);
        }}
      />

      <Sheet
        open={adding}
        onClose={() => setAdding(false)}
        title="Add exercise"
        description={`Pick an exercise for ${workout.name}.`}
      >
        {available.length > 0 && (
          <ul className="sheet-list">
            {available.map((e) => (
              <li key={e.id}>
                <button
                  type="button"
                  className="sheet-row"
                  onClick={() => {
                    actions.addToWorkout(workout, e);
                    setAdding(false);
                  }}
                >
                  <span className="sheet-row__name">{e.name}</span>
                  {e.muscleGroup && <span className="sheet-row__meta">{e.muscleGroup}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
        {available.length === 0 && activeExercises.length > 0 && (
          <p className="gym-note">Every exercise is already in this workout.</p>
        )}
        <Link
          className="dashed-button"
          to={{ module: 'gym', screen: 'exercise', exerciseId: 'new', addTo: workout.id }}
          onClick={() => setAdding(false)}
        >
          <PlusIcon size={18} />
          Create new exercise
        </Link>
      </Sheet>
    </>
  );
}

interface Drag {
  index: number;
  pointerId: number;
  startY: number;
  dy: number;
  step: number;
}

/** Exercise rows with a drag handle. Rows between the source and target slide to make room. */
function ReorderList({
  rows,
  hintId,
  onMove,
  onEdit,
  onRemove,
}: {
  rows: { item: WorkoutItem; exercise: Exercise }[];
  hintId: string;
  onMove: (from: number, to: number) => void;
  onEdit: (item: WorkoutItem) => void;
  onRemove: (item: WorkoutItem, exercise: Exercise) => void;
}) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const target = drag
    ? Math.max(0, Math.min(rows.length - 1, drag.index + Math.round(drag.dy / drag.step)))
    : -1;

  const offsetFor = (i: number): number => {
    if (!drag) return 0;
    if (i === drag.index) return drag.dy;
    if (drag.index < target && i > drag.index && i <= target) return -drag.step;
    if (drag.index > target && i < drag.index && i >= target) return drag.step;
    return 0;
  };

  const start = (e: ReactPointerEvent<HTMLButtonElement>, index: number) => {
    if (e.button !== 0) return;
    const li = e.currentTarget.closest('li');
    const gap = listRef.current ? parseFloat(getComputedStyle(listRef.current).rowGap) || 0 : 0;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({
      index,
      pointerId: e.pointerId,
      startY: e.clientY,
      dy: 0,
      step: (li?.offsetHeight ?? 56) + gap,
    });
  };

  const end = () => {
    if (drag && target !== drag.index) onMove(drag.index, target);
    setDrag(null);
  };

  return (
    <ul ref={listRef} className={`reorder-list${drag ? ' reorder-list--dragging' : ''}`}>
      {rows.map(({ item, exercise }, i) => (
        <li
          key={item.exerciseId}
          className={`reorder-row${drag?.index === i ? ' reorder-row--lifted' : ''}`}
          style={drag ? { transform: `translateY(${offsetFor(i)}px)` } : undefined}
        >
          <button
            type="button"
            className="icon-button reorder-row__handle"
            aria-label={`Reorder ${exercise.name}, position ${i + 1} of ${rows.length}`}
            aria-describedby={hintId}
            onPointerDown={(e) => start(e, i)}
            onPointerMove={(e) => {
              if (drag?.pointerId === e.pointerId)
                setDrag({ ...drag, dy: e.clientY - drag.startY });
            }}
            onPointerUp={end}
            onPointerCancel={() => setDrag(null)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                e.preventDefault();
                const to = i + (e.key === 'ArrowUp' ? -1 : 1);
                onMove(i, to);
                // Keep focus on the moved row's handle after the re-render.
                requestAnimationFrame(() =>
                  listRef.current
                    ?.querySelectorAll<HTMLButtonElement>('.reorder-row__handle')
                    [Math.max(0, Math.min(rows.length - 1, to))]?.focus(),
                );
              }
            }}
          >
            <GripIcon size={22} />
          </button>
          <span className="reorder-row__name">{exercise.name}</span>
          <button
            type="button"
            className="chip-button"
            aria-label={`${exercise.name}: ${formatTarget(item, exercise.kind)}. Change sets and ${exercise.kind === 'time' ? 'seconds' : 'reps'}`}
            onClick={() => onEdit(item)}
          >
            {formatTarget(item, exercise.kind)}
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label={`Remove ${exercise.name}`}
            onClick={() => onRemove(item, exercise)}
          >
            <CloseIcon size={20} />
          </button>
        </li>
      ))}
    </ul>
  );
}

function TargetSheet({
  item,
  position,
  count,
  onMove,
  exercise,
  onClose,
  onSave,
}: {
  item: WorkoutItem | null;
  position: number;
  count: number;
  onMove: (from: number, to: number) => void;
  exercise: Exercise | undefined;
  onClose: () => void;
  onSave: (item: WorkoutItem) => void;
}) {
  const [draft, setDraft] = useState<WorkoutItem | null>(item);
  const [prev, setPrev] = useState(item);
  if (item !== prev) {
    setPrev(item);
    setDraft(item);
  }
  const time = exercise?.kind === 'time';
  const L = GYM.limits;
  return (
    <Sheet
      open={item !== null}
      onClose={onClose}
      title={exercise?.name ?? 'Sets and reps'}
      description={time ? 'Sets and seconds per set.' : 'Sets and reps per set.'}
      footer={
        <button type="button" className="primary-button" onClick={() => draft && onSave(draft)}>
          Save
        </button>
      }
    >
      {draft && (
        <div className="target-editor">
          <Stepper
            label="Sets"
            unitLabel="sets"
            value={draft.sets}
            step={1}
            min={L.setsMin}
            max={L.setsMax}
            onStep={(d) => setDraft((x) => (x ? { ...x, sets: clampSets(x.sets + d) } : x))}
            onSet={(v) => setDraft((x) => (x ? { ...x, sets: clampSets(v) } : x))}
          />
          <Stepper
            label={time ? 'Seconds' : 'Reps'}
            unitLabel={time ? 'seconds' : 'reps'}
            value={draft.target}
            step={time ? GYM.timeStepS : GYM.repStep}
            min={L.targetMin}
            max={L.targetMax}
            onStep={(d) => setDraft((x) => (x ? { ...x, target: clampTarget(x.target + d) } : x))}
            onSet={(v) => setDraft((x) => (x ? { ...x, target: clampTarget(v) } : x))}
          />
          {count > 1 && (
            <div className="target-editor__order">
              <p className="field__label">
                Position {position + 1} of {count}
              </p>
              <div className="link-editor__actions">
                <button
                  type="button"
                  className="secondary-button"
                  aria-disabled={position <= 0}
                  onClick={() => position > 0 && onMove(position, position - 1)}
                >
                  Move up
                </button>
                <button
                  type="button"
                  className="secondary-button"
                  aria-disabled={position >= count - 1}
                  onClick={() => position < count - 1 && onMove(position, position + 1)}
                >
                  Move down
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}
