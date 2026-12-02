import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { CloseIcon, PlusIcon, VideoIcon } from '../../../app/icons';
import { goBack, navigate, type Route } from '../../../app/router';
import { GYM } from '../../../config/gym';
import {
  formatRest,
  hasErrors,
  linkHost,
  validateExercise,
  validateLink,
  type Exercise,
  type ExerciseDraft,
  type ExerciseErrors,
  type ExerciseKind,
  type VideoLink,
  youTubeId,
} from '../model';
import { EmptyState, Pills, ScreenHeader } from '../ui/parts';
import { VideoSheet } from '../ui/VideoSheet';
import { useGymActions, useGymData } from '../useGym';

export function ExerciseScreen({
  exerciseId,
  addTo,
}: {
  exerciseId: string;
  addTo?: string | undefined;
}) {
  const { exerciseById, workouts, loaded } = useGymData();
  const existing = exerciseId === 'new' ? null : (exerciseById.get(exerciseId) ?? null);
  const parent: Route = addTo
    ? { module: 'gym', screen: 'workouts', workoutId: addTo }
    : { module: 'gym', screen: 'exercises' };

  if (exerciseId !== 'new' && !existing) {
    return (
      <div className="gym-screen">
        <ScreenHeader title="Edit exercise" parent={parent} />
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
  // Remount when switching exercises so the form starts from the stored values.
  return (
    <ExerciseForm
      key={exerciseId}
      existing={existing}
      workouts={workouts}
      addTo={addTo}
      parent={parent}
    />
  );
}

function ExerciseForm({
  existing,
  workouts,
  addTo,
  parent,
}: {
  existing: Exercise | null;
  workouts: ReturnType<typeof useGymData>['workouts'];
  addTo: string | undefined;
  parent: Route;
}) {
  const { saveExercise, archiveExercise } = useGymActions();
  const formId = useId();
  const errorSummary = useRef<HTMLParagraphElement>(null);
  const [draft, setDraft] = useState<ExerciseDraft>(() => ({
    name: existing?.name ?? '',
    muscleGroup: existing?.muscleGroup ?? '',
    kind: existing?.kind ?? 'weight',
    videoLinks: existing?.videoLinks ?? [],
    notes: existing?.notes ?? '',
    restSeconds: existing?.restSeconds ?? GYM.rest.defaultS,
  }));
  const [usedIn, setUsedIn] = useState<string[]>(() =>
    existing
      ? workouts.filter((w) => w.items.some((i) => i.exerciseId === existing.id)).map((w) => w.id)
      : addTo
        ? [addTo]
        : [],
  );
  const [errors, setErrors] = useState<ExerciseErrors>({});
  const [newLink, setNewLink] = useState<{ label: string; url: string } | null>(null);
  const [playing, setPlaying] = useState<VideoLink | null>(null);

  const set = <K extends keyof ExerciseDraft>(key: K, value: ExerciseDraft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const links =
      newLink && (newLink.url.trim() || newLink.label.trim())
        ? [...draft.videoLinks, newLink]
        : draft.videoLinks;
    const { value, errors: found } = validateExercise({ ...draft, videoLinks: links });
    setErrors(found);
    if (hasErrors(found)) {
      requestAnimationFrame(() =>
        errorSummary.current?.parentElement
          ?.querySelector<HTMLElement>('[aria-invalid="true"]')
          ?.focus(),
      );
      return;
    }
    saveExercise(value, existing, usedIn);
    goBack(parent);
  };

  const linkErrors = errors.links ?? {};
  const pendingIndex = draft.videoLinks.length;

  return (
    <div className="gym-screen">
      <ScreenHeader
        title={existing ? 'Edit exercise' : 'New exercise'}
        parent={parent}
        action={
          <button type="submit" form={formId} className="text-button">
            Save
          </button>
        }
      />
      <main className="gym-screen__main">
        <form id={formId} className="gym-form" noValidate onSubmit={submit}>
          {hasErrors(errors) && (
            <p ref={errorSummary} className="form-error-summary">
              Fix the highlighted fields to save.
            </p>
          )}
          <Field label="Name" error={errors.name}>
            {(props) => (
              <input
                {...props}
                value={draft.name}
                maxLength={GYM.limits.exerciseName}
                autoComplete="off"
                autoCapitalize="sentences"
                placeholder="Overhead press"
                onChange={(e) => set('name', e.target.value)}
              />
            )}
          </Field>
          <Field label="Muscle group" error={errors.muscleGroup}>
            {(props) => (
              <input
                {...props}
                value={draft.muscleGroup}
                maxLength={GYM.limits.muscleGroup}
                autoComplete="off"
                autoCapitalize="sentences"
                placeholder="Shoulders"
                onChange={(e) => set('muscleGroup', e.target.value)}
              />
            )}
          </Field>

          <fieldset className="gym-fieldset">
            <legend className="field__label">Track</legend>
            <div className="segmented">
              {(
                [
                  ['weight', 'Weight × reps'],
                  ['time', 'Time'],
                ] as [ExerciseKind, string][]
              ).map(([kind, label]) => (
                <label key={kind} className="segmented__option">
                  <input
                    type="radio"
                    name={`${formId}-kind`}
                    value={kind}
                    checked={draft.kind === kind}
                    onChange={() => set('kind', kind)}
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <Field label="Rest between sets">
            {(props) => (
              <select
                {...props}
                value={draft.restSeconds}
                onChange={(e) => set('restSeconds', Number(e.target.value))}
              >
                {restOptions(draft.restSeconds).map((s) => (
                  <option key={s} value={s}>
                    {formatRest(s)}
                  </option>
                ))}
              </select>
            )}
          </Field>

          {workouts.length > 0 && (
            <div className="gym-fieldset">
              <p className="field__label" id={`${formId}-used`}>
                Used in
              </p>
              <Pills
                label="Used in workouts"
                options={workouts.map((w) => ({ id: w.id, label: w.letter, name: w.name }))}
                selected={usedIn}
                onToggle={(id) =>
                  setUsedIn((list) =>
                    list.includes(id) ? list.filter((x) => x !== id) : [...list, id],
                  )
                }
              />
            </div>
          )}

          <section className="links-card" aria-labelledby={`${formId}-links`}>
            <h2 id={`${formId}-links`} className="links-card__title">
              Video links
            </h2>
            {draft.videoLinks.length > 0 && (
              <ul className="links-card__list">
                {draft.videoLinks.map((link, i) => (
                  <li key={`${link.url}-${i}`} className="link-row">
                    <span className="link-row__icon">
                      <VideoIcon size={20} />
                    </span>
                    {youTubeId(link.url) ? (
                      <button
                        type="button"
                        className="link-row__text"
                        aria-haspopup="dialog"
                        onClick={() => setPlaying(link)}
                      >
                        <span className="link-row__label">{link.label || linkHost(link.url)}</span>
                        <span className="link-row__host">Play · {linkHost(link.url)}</span>
                      </button>
                    ) : (
                      <a
                        className="link-row__text"
                        href={link.url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <span className="link-row__label">{link.label || linkHost(link.url)}</span>
                        <span className="link-row__host">{linkHost(link.url)}</span>
                      </a>
                    )}
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Remove ${link.label || linkHost(link.url)}`}
                      onClick={() =>
                        set(
                          'videoLinks',
                          draft.videoLinks.filter((_, j) => j !== i),
                        )
                      }
                    >
                      <CloseIcon size={20} />
                    </button>
                    {linkErrors[i] && <p className="field__error">{linkErrors[i]}</p>}
                  </li>
                ))}
              </ul>
            )}
            {newLink ? (
              <div className="link-editor">
                <Field label="Link" error={linkErrors[pendingIndex]}>
                  {(props) => (
                    <input
                      {...props}
                      type="url"
                      inputMode="url"
                      value={newLink.url}
                      autoComplete="off"
                      placeholder="https://youtube.com/watch?v=…"
                      onChange={(e) => setNewLink({ ...newLink, url: e.target.value })}
                    />
                  )}
                </Field>
                <Field label="Label (optional)">
                  {(props) => (
                    <input
                      {...props}
                      value={newLink.label}
                      maxLength={GYM.limits.videoLabel}
                      autoComplete="off"
                      placeholder="Form video"
                      onChange={(e) => setNewLink({ ...newLink, label: e.target.value })}
                    />
                  )}
                </Field>
                <div className="link-editor__actions">
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => setNewLink(null)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="primary-button"
                    onClick={() => {
                      const result = validateLink(newLink);
                      if ('error' in result) {
                        setErrors({ ...errors, links: { [pendingIndex]: result.error } });
                        return;
                      }
                      set('videoLinks', [...draft.videoLinks, result.value]);
                      setNewLink(null);
                      setErrors((current) => {
                        const next = { ...current };
                        delete next.links;
                        return next;
                      });
                    }}
                  >
                    Add link
                  </button>
                </div>
              </div>
            ) : (
              draft.videoLinks.length < GYM.limits.videoLinks && (
                <button
                  type="button"
                  className="dashed-button"
                  onClick={() => setNewLink({ label: '', url: '' })}
                >
                  <PlusIcon size={18} />
                  Add video link
                </button>
              )
            )}
            <VideoSheet link={playing} onClose={() => setPlaying(null)} />
          </section>

          <Field label="Notes" error={errors.notes}>
            {(props) => (
              <textarea
                {...props}
                rows={3}
                value={draft.notes}
                maxLength={GYM.limits.notes}
                placeholder="Brace the core, ribs down."
                onChange={(e) => set('notes', e.target.value)}
              />
            )}
          </Field>

          {existing && (
            <button
              type="button"
              className="danger-button"
              onClick={() => {
                archiveExercise(existing);
                navigate(parent, { replace: true });
              }}
            >
              Archive exercise
            </button>
          )}
        </form>
      </main>
    </div>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string | undefined;
  children: (props: {
    id: string;
    className: string;
    'aria-invalid': boolean | undefined;
    'aria-describedby': string | undefined;
  }) => ReactNode;
}) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      {children({
        id,
        className: 'field__input',
        'aria-invalid': error ? true : undefined,
        'aria-describedby': error ? errorId : undefined,
      })}
      {error && (
        <p id={errorId} className="field__error">
          {error}
        </p>
      )}
    </div>
  );
}

/** The preset choices, plus the current value if it is not one of them. */
function restOptions(current: number): number[] {
  const list: number[] = [...GYM.rest.options];
  return list.includes(current) ? list : [...list, current].sort((a, b) => a - b);
}
