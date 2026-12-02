import { useState } from 'react';
import { Link } from '../../../app/Link';
import {
  CheckIcon,
  ChevronRight,
  ChevronUp,
  CloseIcon,
  PickListIcon,
  SparkIcon,
  SwapIcon,
  VideoIcon,
} from '../../../app/icons';
import { goBack, navigate } from '../../../app/router';
import { GYM } from '../../../config/gym';
import {
  formatKg,
  formatSet,
  formatTarget,
  type Exercise,
  type Session,
  type SetLog,
  type VideoLink,
  type Workout,
  youTubeId,
} from '../model';
import {
  describeSets,
  itemFor,
  knownAlternatives,
  lastSessionWith,
  nextOpen,
  planRows,
  prefillSet,
  recentSets,
  type PlanRow,
} from '../planning';
import { useAlternatives } from '../suggestion/useAlternatives';
import { useSuggestion } from '../suggestion/useSuggestion';
import { useRestTimer } from '../useRestTimer';
import { RestBar } from '../ui/RestBar';
import { Stepper } from '../ui/Stepper';
import { EmptyState } from '../ui/parts';
import { VideoSheet } from '../ui/VideoSheet';
import { useGymActions, useGymData } from '../useGym';
import { ExercisePicker } from './ExercisePicker';

const HUB = { module: 'gym', screen: 'hub' } as const;

export function FocusScreen({
  sessionId,
  exerciseId,
}: {
  sessionId: string;
  exerciseId?: string | undefined;
}) {
  const data = useGymData();
  const session = data.sessions.find((s) => s.id === sessionId);

  if (!session || session.finishedAt !== null) {
    return (
      <div className="gym-screen">
        <main className="gym-screen__main">
          {data.loaded && (
            <EmptyState
              title="This workout is closed"
              body="It was finished, possibly on another device."
              action={
                <Link className="primary-button" to={HUB} replace>
                  Back to GymWork
                </Link>
              }
            />
          )}
        </main>
      </div>
    );
  }
  return <Focus session={session} exerciseId={exerciseId} data={data} />;
}

function Focus({
  session,
  exerciseId,
  data,
}: {
  session: Session;
  exerciseId: string | undefined;
  data: ReturnType<typeof useGymData>;
}) {
  const actions = useGymActions();
  const [pickerOpen, setPickerOpen] = useState(false);
  const timer = useRestTimer(session.id);
  const workout = data.workouts.find((w) => w.id === session.workoutId);
  const requested = exerciseId ? data.exerciseById.get(exerciseId) : undefined;
  const rowsNoCurrent = planRows(session, workout, data.exercises, undefined);
  const current = requested ?? (nextOpen(rowsNoCurrent) ?? rowsNoCurrent[0])?.exercise;
  const rows = planRows(session, workout, data.exercises, current?.id);
  const doneCount = rows.filter((r) => r.state === 'done').length;

  const open = (id: string) =>
    navigate(
      { module: 'gym', screen: 'session', sessionId: session.id, exerciseId: id },
      { replace: true },
    );

  return (
    <div className="gym-screen focus">
      <header className="focus__header">
        <button
          type="button"
          className="icon-button"
          aria-label="Close workout"
          onClick={() => goBack(HUB)}
        >
          <CloseIcon />
        </button>
        <div className="focus__titles">
          <h1 className="focus__title">{current?.name ?? session.workoutName}</h1>
          <p className="focus__subtitle">
            {workout ? `Workout ${workout.letter}` : session.workoutName} · {doneCount} of{' '}
            {rows.length} done
            {current &&
              ` · target ${formatTarget(itemFor(data.workouts, current, session.workoutId), current.kind)}`}
          </p>
        </div>
        <button type="button" className="text-button" onClick={() => actions.finish(session.id)}>
          Finish
        </button>
      </header>

      {rows.length > 0 && <SegmentBar rows={rows} />}

      <main className="gym-screen__main focus__main">
        {current ? (
          <ExercisePanel
            key={current.id}
            session={session}
            exercise={current}
            rows={rows}
            data={data}
            onNext={open}
            onLogged={(e) => timer.start(e.name, e.restSeconds)}
          />
        ) : (
          <EmptyState
            title={`${session.workoutName} has no exercises`}
            body="Switch to another workout, or add exercises to this one."
            action={
              <button type="button" className="primary-button" onClick={() => setPickerOpen(true)}>
                Switch workout
              </button>
            }
          />
        )}
      </main>

      <div className="focus__dock">
        {timer.rest && (
          <RestBar rest={timer.rest} now={timer.now} onAdjust={timer.adjust} onStop={timer.stop} />
        )}
        <button
          type="button"
          className="secondary-button focus__all"
          onClick={() => setPickerOpen(true)}
        >
          <PickListIcon size={20} />
          All exercises · pick any order
          <ChevronUp size={18} />
        </button>
      </div>

      <ExercisePicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        session={session}
        workout={workout}
        workouts={data.workouts}
        rows={rows}
        onPick={(id) => {
          open(id);
          setPickerOpen(false);
        }}
        onSwitch={(w: Workout) => actions.switchTo(session.id, w)}
        onFinish={() => {
          setPickerOpen(false);
          actions.finish(session.id);
        }}
      />
    </div>
  );
}

function SegmentBar({ rows }: { rows: readonly PlanRow[] }) {
  const done = rows.filter((r) => r.state === 'done').length;
  return (
    <div
      className="segment-bar"
      role="progressbar"
      aria-label="Exercises done"
      aria-valuemin={0}
      aria-valuemax={rows.length}
      aria-valuenow={done}
      aria-valuetext={`${done} of ${rows.length} exercises done`}
    >
      {rows.map((r) => (
        <span key={r.exercise.id} className={`segment-bar__part segment-bar__part--${r.state}`} />
      ))}
    </div>
  );
}

function ExercisePanel({
  session,
  exercise,
  rows,
  data,
  onNext,
  onLogged,
}: {
  session: Session;
  exercise: Exercise;
  rows: readonly PlanRow[];
  data: ReturnType<typeof useGymData>;
  onNext: (id: string) => void;
  /** A new set was logged (not an edit): starts the rest timer. */
  onLogged: (exercise: Exercise) => void;
}) {
  const actions = useGymActions();
  const item = itemFor(data.workouts, exercise, session.workoutId);
  const entry = session.entries.find((e) => e.exerciseId === exercise.id);
  const logged = entry?.sets ?? [];
  const time = exercise.kind === 'time';
  const [editing, setEditing] = useState<number | null>(null);

  // The draft restarts from the prefill whenever a set is logged or editing ends.
  const draftKey = `${logged.length}:${editing ?? ''}`;
  const initial = (): SetLog =>
    editing !== null && logged[editing]
      ? logged[editing]
      : prefillSet(data.sessions, session, exercise.id, logged.length, item.target);
  const [draft, setDraft] = useState<SetLog>(initial);
  const [prevKey, setPrevKey] = useState(draftKey);
  if (draftKey !== prevKey) {
    setPrevKey(draftKey);
    setDraft(initial());
  }

  const { state: suggestion, request, dismiss } = useSuggestion(exercise.id);
  const alternatives = useAlternatives(exercise.id);
  const [playing, setPlaying] = useState<VideoLink | null>(null);
  const last = lastSessionWith(data.sessions, exercise.id, session.id);
  const video = exercise.videoLinks[0];
  const next = entry?.done ? nextOpen(rows, exercise.id) : undefined;
  const setNumber = editing !== null ? editing + 1 : logged.length + 1;
  // No history yet: a 0 kg target is not advice, so show guidance without numbers to apply.
  const startLight = !time && suggestion.status !== 'idle' && suggestion.suggestion.weight === 0;

  const stepWeight = (d: number) =>
    setDraft((s) => ({
      ...s,
      weight: Math.min(GYM.maxWeightKg, Math.max(0, Math.round((s.weight + d) * 100) / 100)),
    }));
  const stepReps = (d: number) =>
    setDraft((s) => ({ ...s, reps: Math.min(GYM.maxReps, Math.max(0, s.reps + d)) }));

  const heading =
    editing !== null
      ? `Editing set ${setNumber}`
      : setNumber > item.sets
        ? `Extra set ${setNumber}`
        : `Set ${setNumber} of ${item.sets}`;

  return (
    <div className="exercise-panel">
      <section className="set-card" aria-label={heading}>
        <p className="set-card__eyebrow">{heading}</p>
        {!time && (
          <Stepper
            label="Weight (kg)"
            unitLabel="kilograms"
            value={draft.weight}
            step={GYM.weightStepKg}
            max={GYM.maxWeightKg}
            decimals
            onStep={stepWeight}
            onSet={(v) => setDraft((s) => ({ ...s, weight: v }))}
          />
        )}
        <Stepper
          label={time ? 'Seconds' : 'Reps'}
          unitLabel={time ? 'seconds' : 'reps'}
          value={draft.reps}
          step={time ? GYM.timeStepS : GYM.repStep}
          max={GYM.maxReps}
          onStep={stepReps}
          onSet={(v) => setDraft((s) => ({ ...s, reps: v }))}
        />
        <p className="set-card__last">
          {last
            ? `Last time: ${describeSets(last.entry.sets, exercise.kind)}`
            : 'First time logging this exercise.'}
        </p>
      </section>

      {logged.length > 0 && (
        <ul className="set-chips" aria-label="Logged sets">
          {logged.map((s, i) => (
            <li key={i}>
              <button
                type="button"
                className="set-chip"
                aria-pressed={editing === i}
                aria-label={`Edit set ${i + 1}: ${time ? `${s.reps} seconds` : `${formatKg(s.weight)} kilograms, ${s.reps} reps`}`}
                onClick={() => setEditing(editing === i ? null : i)}
              >
                <CheckIcon size={14} />
                Set {i + 1} · {formatSet(s, exercise.kind)}
              </button>
            </li>
          ))}
        </ul>
      )}

      {editing !== null ? (
        <div className="edit-actions">
          <button
            type="button"
            className="log-button"
            onClick={() => {
              actions.edit(session.id, exercise, editing, draft);
              setEditing(null);
            }}
          >
            Update set {setNumber}
          </button>
          <div className="edit-actions__row">
            <button type="button" className="secondary-button" onClick={() => setEditing(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="secondary-button secondary-button--danger"
              onClick={() => {
                actions.remove(session.id, exercise, editing);
                setEditing(null);
              }}
            >
              Remove set
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="log-button"
          disabled={logged.length >= GYM.limits.entrySets}
          onClick={() => {
            actions.log(session.id, exercise, draft, item.sets);
            onLogged(exercise);
          }}
        >
          Log set {setNumber}
        </button>
      )}

      {next && editing === null && (
        <button type="button" className="next-button" onClick={() => onNext(next.exercise.id)}>
          <span>
            <span className="next-button__eyebrow">Next up</span>
            <span className="next-button__name">{next.exercise.name}</span>
          </span>
          <ChevronRight size={20} />
        </button>
      )}

      <div className="focus-tools">
        {video && youTubeId(video.url) ? (
          <button
            type="button"
            className="tool-button tool-button--muted"
            aria-haspopup="dialog"
            onClick={() => setPlaying(video)}
          >
            <VideoIcon size={18} />
            Form video
          </button>
        ) : video ? (
          // Links saved before only YouTube was accepted still open outside the app.
          <a
            className="tool-button tool-button--muted"
            href={video.url}
            target="_blank"
            rel="noreferrer"
          >
            <VideoIcon size={18} />
            Form video
          </a>
        ) : (
          <Link
            className="tool-button tool-button--muted"
            to={{ module: 'gym', screen: 'exercise', exerciseId: exercise.id }}
          >
            <VideoIcon size={18} />
            Add video
          </Link>
        )}
        <button
          type="button"
          className="tool-button"
          aria-expanded={suggestion.status !== 'idle'}
          onClick={() =>
            void request({
              exerciseName: exercise.name,
              kind: exercise.kind,
              targetSets: item.sets,
              target: item.target,
              history: recentSets(
                data.sessions,
                exercise.id,
                GYM.suggestion.historySessions,
                session.id,
              ),
              today: logged,
            })
          }
        >
          <SparkIcon size={18} />
          Suggest
        </button>
        <button
          type="button"
          className="tool-button"
          aria-expanded={alternatives.state.status !== 'idle'}
          onClick={() =>
            void alternatives.request({
              exerciseName: exercise.name,
              muscleGroup: exercise.muscleGroup,
              kind: exercise.kind,
              known: knownAlternatives(data.exercises, exercise),
            })
          }
        >
          <SwapIcon size={18} />
          Alternatives
        </button>
        <button
          type="button"
          className="tool-button tool-button--toggle"
          aria-pressed={entry?.done ?? false}
          onClick={() => actions.markDone(session.id, exercise, !(entry?.done ?? false))}
        >
          <CheckIcon size={16} />
          {entry?.done ? 'Done' : 'Mark done'}
        </button>
      </div>

      {suggestion.status !== 'idle' && (
        <div className="suggestion">
          <div className="suggestion__head">
            <p className="suggestion__eyebrow">
              {suggestion.status === 'ai'
                ? 'Suggestion · AI'
                : suggestion.status === 'loading'
                  ? 'Rule-based suggestion · asking AI…'
                  : 'Rule-based suggestion'}
            </p>
            <button
              type="button"
              className="icon-button icon-button--on-brand"
              aria-label="Dismiss suggestion"
              onClick={dismiss}
            >
              <CloseIcon size={18} />
            </button>
          </div>
          <p className="suggestion__value">
            {time
              ? `Try ${suggestion.suggestion.reps} s on every set`
              : startLight
                ? `Start light: ${suggestion.suggestion.reps} clean reps`
                : `Try ${formatKg(suggestion.suggestion.weight)} kg × ${suggestion.suggestion.reps} on every set`}
          </p>
          <p className="suggestion__reason">
            {suggestion.suggestion.reason}
            {suggestion.status === 'rule' && suggestion.note && ` ${suggestion.note}`}
          </p>
          {editing === null && !startLight && (
            <button
              type="button"
              className="suggestion__apply"
              onClick={() =>
                setDraft({ weight: suggestion.suggestion.weight, reps: suggestion.suggestion.reps })
              }
            >
              Use these numbers
            </button>
          )}
        </div>
      )}

      {alternatives.state.status !== 'idle' && (
        <div className="suggestion">
          <div className="suggestion__head">
            <p className="suggestion__eyebrow">
              {alternatives.state.status === 'loading'
                ? 'Alternatives · asking AI…'
                : 'Alternatives · AI'}
            </p>
            <button
              type="button"
              className="icon-button icon-button--on-brand"
              aria-label="Dismiss alternatives"
              onClick={alternatives.dismiss}
            >
              <CloseIcon size={18} />
            </button>
          </div>
          {alternatives.state.status === 'loading' && (
            <p className="suggestion__reason">Finding exercises that work the same muscles.</p>
          )}
          {alternatives.state.status === 'failed' && (
            <p className="suggestion__reason">{alternatives.state.message}</p>
          )}
          {alternatives.state.status === 'ready' && (
            <ul className="alternatives">
              {alternatives.state.items.map((alt) => (
                <li key={alt.name}>
                  <p className="suggestion__value">{alt.name}</p>
                  <p className="suggestion__reason">{alt.reason}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <VideoSheet link={playing} onClose={() => setPlaying(null)} />
    </div>
  );
}
