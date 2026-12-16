import { ChevronDown, ChevronUp, Copy, Minus, Plus, Trash } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useBlocker } from 'react-router';
import { EditorShell } from '../components/Screen.tsx';
import { ExercisePicker } from '../components/ExercisePicker.tsx';
import { ExerciseThumb } from '../components/ExerciseThumb.tsx';
import { Button, ConfirmDialog, Field, IconButton, inputClass } from '../components/ui.tsx';
import { useToast, useTraining } from '../context/appState.tsx';
import {
  deleteWorkout,
  findPreviousPerformance,
  getBodyWeightOnDate,
  getWorkoutDetail,
  saveWorkout,
  type WorkoutDetail,
} from '../db/repository.ts';
import { clearEditorState, editorIsNewer, readEditorState, writeEditorState } from '../lib/editorStorage.ts';
import { errorMessage } from '../lib/errors.ts';
import { formatDurationFromTimes, formatLongDate, formatPrevious, formatTimestamp } from '../lib/format.ts';
import { muscleLabel, nextSetType, SET_TYPE_LABELS, WORKOUT_TITLE_SUGGESTIONS } from '../lib/labels.ts';
import { recentLoggedExercises } from '../lib/metrics.ts';
import type { Exercise, WeightUnit, WorkoutStatus } from '../types/models.ts';
import { weightForInput, weightStep } from '../lib/units.ts';
import {
  emptySet,
  isEmptyForm,
  setsFromPrevious,
  toWorkoutInput,
  validateComplete,
  type ExerciseDraft,
  type FormState,
  type SetDraft,
} from '../lib/workoutForm.ts';

export function WorkoutFormPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { log, settings } = useTraining();
  const recentExercises = useMemo(() => recentLoggedExercises(log), [log]);
  const toast = useToast();
  const [form, setForm] = useState<FormState | null>(null);
  const [ready, setReady] = useState(false);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveLabel, setSaveLabel] = useState<string | null>(null);
  const [baseline, setBaseline] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [removeIndex, setRemoveIndex] = useState<number | null>(null);
  const [trackedId, setTrackedId] = useState(id);
  const formRef = useRef<FormState | null>(null);
  const unitRef = useRef<WeightUnit>(settings.weightUnit);
  const allowLeave = useRef(false);
  const generation = useRef(0);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const lastSaved = useRef('');
  const bodyWeightTouched = useRef(false);
  const statusRef = useRef<WorkoutStatus>('draft');
  const dirtyRef = useRef(false);

  const serialized = form ? JSON.stringify(form) : '';
  const dirty = form?.status === 'completed' && serialized !== baseline;

  useEffect(() => {
    unitRef.current = settings.weightUnit;
    formRef.current = form;
    statusRef.current = form?.status ?? 'draft';
    dirtyRef.current = dirty;
  });

  const persist = useCallback((snapshot: FormState, status: WorkoutStatus) => {
    const scheduled = generation.current;
    const run = queue.current.then(async () => {
      if (status === 'draft' && generation.current !== scheduled) return;
      await saveWorkout(toWorkoutInput(snapshot, status, unitRef.current));
    });
    queue.current = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }, []);

  useEffect(() => {
    let cancelled = false;
    setReady(false);
    setMissing(false);
    void (async () => {
      const detail = await getWorkoutDetail(id);
      if (cancelled) return;
      if (!detail) {
        setMissing(true);
        setReady(true);
        return;
      }
      const bodyEntry = await getBodyWeightOnDate(detail.workout.date);
      const bodyWeight = bodyEntry ? weightForInput(bodyEntry.weight, bodyEntry.unit, unitRef.current) : '';
      const dbForm = detailToForm(detail, bodyWeight, unitRef.current);
      const withLabels = await withPrevious(dbForm, unitRef.current);
      if (cancelled) return;
      const stored = readEditorState(id);
      const initial = stored && editorIsNewer(stored.savedAt, withLabels.updatedAt) ? stored.form : withLabels;
      lastSaved.current = JSON.stringify(withLabels);
      bodyWeightTouched.current = false;
      setBaseline(JSON.stringify(withLabels));
      setForm(initial);
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  useLayoutEffect(() => {
    if (!form || !ready) return;
    writeEditorState(form);
  }, [form, ready]);

  useEffect(() => {
    if (!form || !ready) return;
    if (form.status !== 'draft' || isEmptyForm(form) || JSON.stringify(form) === lastSaved.current) return;
    const scheduled = generation.current;
    const snapshot = form;
    const handle = window.setTimeout(() => {
      if (generation.current !== scheduled) return;
      void persist(snapshot, 'draft')
        .then(() => {
          lastSaved.current = JSON.stringify(snapshot);
          setSaveLabel('Draft saved on this device');
        })
        .catch(() => setSaveLabel('Could not save draft'));
    }, 400);
    return () => window.clearTimeout(handle);
  }, [form, persist, ready]);

  const labelKey = `${form?.id ?? ''}|${form?.date ?? ''}|${form?.startTime ?? ''}|${form?.exercises.length ?? 0}`;
  useEffect(() => {
    if (!ready) return;
    const handle = window.setTimeout(() => {
      const current = formRef.current;
      if (!current) return;
      void refreshLabels(current, unitRef.current, setForm);
    }, 200);
    return () => window.clearTimeout(handle);
  }, [labelKey, ready]);

  useEffect(() => {
    const flushDraft = () => {
      const current = formRef.current;
      if (!current || allowLeave.current || current.status !== 'draft' || isEmptyForm(current)) return;
      writeEditorState(current);
      void persist(current, 'draft');
    };
    const onHide = () => {
      if (document.visibilityState === 'hidden') flushDraft();
    };
    window.addEventListener('hashchange', flushDraft);
    window.addEventListener('pagehide', flushDraft);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('hashchange', flushDraft);
      window.removeEventListener('pagehide', flushDraft);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [persist]);

  const blocker = useBlocker(() => !allowLeave.current && statusRef.current === 'completed' && dirtyRef.current);

  function update(recipe: (current: FormState) => FormState) {
    setForm((current) => (current ? recipe(current) : current));
  }

  async function requestBack() {
    const current = formRef.current;
    if (!current) {
      navigate('/workouts');
      return;
    }
    if (current.status === 'draft' && isEmptyForm(current)) {
      allowLeave.current = true;
      generation.current += 1;
      clearEditorState(current.id);
      await queue.current.then(() => deleteWorkout(current.id));
      navigate('/workouts');
      return;
    }
    if (current.status === 'draft') {
      allowLeave.current = true;
      generation.current += 1;
      try {
        await persist(current, 'draft');
        navigate('/workouts');
      } catch (err) {
        allowLeave.current = false;
        setError(errorMessage(err, 'Could not save the draft.'));
      }
      return;
    }
    if (window.history.length > 1) navigate(-1);
    else navigate('/workouts');
  }

  async function finish(status: WorkoutStatus, success: string) {
    if (!form) return;
    if (status === 'completed') {
      const problem = validateComplete(form);
      if (problem) {
        setError(problem);
        return;
      }
    }
    setError(null);
    generation.current += 1;
    allowLeave.current = true;
    try {
      await persist({ ...form, status }, status);
      clearEditorState(form.id);
      if (status === 'completed') {
        navigate('/workouts');
        toast(success);
      } else {
        navigate('/workouts');
        toast(success);
      }
    } catch (err) {
      allowLeave.current = false;
      setError(errorMessage(err, 'Could not save the workout.'));
    }
  }

  async function saveChanges() {
    if (!form) return;
    const problem = validateComplete(form);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    generation.current += 1;
    try {
      await persist(form, 'completed');
      clearEditorState(form.id);
      const saved = JSON.stringify(form);
      lastSaved.current = saved;
      setBaseline(saved);
      setSaveLabel('Saved');
      toast('Workout updated');
    } catch (err) {
      setError(errorMessage(err, 'Could not save the workout.'));
    }
  }

  async function addExercise(exercise: Exercise) {
    const current = formRef.current;
    if (!current) return;
    const previous = await findPreviousPerformance(exercise.id, current);
    update((value) => ({
      ...value,
      exercises: [
        ...value.exercises,
        {
          id: crypto.randomUUID(),
          exerciseId: exercise.id,
          name: exercise.name,
          muscleGroup: exercise.muscleGroup,
          equipment: exercise.equipment,
          notes: '',
          previousLabel: previous ? formatPrevious(previous.date, previous.sets, settings.weightUnit) : null,
          sets: previous ? setsFromPrevious(previous.sets, settings.weightUnit) : [emptySet()],
        },
      ],
    }));
    setPickerOpen(false);
  }

  async function removeThisWorkout() {
    if (!form) return;
    allowLeave.current = true;
    generation.current += 1;
    clearEditorState(form.id);
    await queue.current.then(() => deleteWorkout(form.id));
    navigate('/workouts');
    toast('Workout deleted');
  }

  if (trackedId !== id) {
    setTrackedId(id);
    setReady(false);
    setForm(null);
    setMissing(false);
    setError(null);
  }

  if (!ready || trackedId !== id) {
    return (
      <EditorShell title="Workout" onBack={() => navigate('/workouts')}>
        <p className="text-sm text-muted">Loading workout…</p>
      </EditorShell>
    );
  }

  if (missing || !form) {
    return (
      <EditorShell title="Workout" onBack={() => navigate('/workouts')}>
        <p className="text-sm text-muted">That workout is not on this device.</p>
      </EditorShell>
    );
  }

  const duration = formatDurationFromTimes(form.startTime, form.endTime);

  return (
    <EditorShell
      title={form.status === 'draft' ? 'Log workout' : 'Edit workout'}
      onBack={() => void requestBack()}
      trailing={
        <IconButton label="Delete workout" onClick={() => setConfirmDelete(true)}>
          <Trash size={18} />
        </IconButton>
      }
      footer={
        <div>
          {error ? <p className="mb-2 text-sm text-danger">{error}</p> : null}
          {saveLabel ? <p className="mb-2 text-center text-xs text-muted">{saveLabel}</p> : null}
          {form.status === 'draft' ? (
            <div className="flex gap-2">
              <Button variant="secondary" className="flex-1" onClick={() => void finish('draft', 'Draft saved')}>
                Save draft
              </Button>
              <Button className="flex-[1.4]" onClick={() => void finish('completed', 'Workout saved')}>
                Complete
              </Button>
            </div>
          ) : (
            <Button className="w-full" onClick={() => void saveChanges()}>
              Save changes
            </Button>
          )}
        </div>
      }
    >
      <div className="space-y-4 pb-6">
        <Field label="Workout date" hint="This is the day you trained, not the day you enter it. Any past date is allowed.">
          <input
            type="date"
            value={form.date}
            onChange={(event) => {
              const date = event.target.value;
              update((current) => {
                if (bodyWeightTouched.current) return { ...current, date };
                const entry = log.bodyWeights
                  .filter((item) => item.date === date)
                  .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
                return {
                  ...current,
                  date,
                  bodyWeight: entry ? weightForInput(entry.weight, entry.unit, settings.weightUnit) : '',
                };
              });
            }}
            className={inputClass}
          />
        </Field>
        <p className="text-xs leading-relaxed text-muted">
          Workout date {formatLongDate(form.date)}. Record created {formatTimestamp(form.createdAt)}.
        </p>

        <Field label="Title">
          <input
            value={form.title}
            onChange={(event) => update((current) => ({ ...current, title: event.target.value }))}
            placeholder="Push, pull, legs…"
            className={inputClass}
          />
        </Field>
        <div className="no-scrollbar flex gap-2 overflow-x-auto">
          {WORKOUT_TITLE_SUGGESTIONS.map((title) => (
            <button
              key={title}
              type="button"
              onClick={() => update((current) => ({ ...current, title }))}
              className="h-9 shrink-0 rounded-full border border-line bg-surface px-3 text-sm font-medium"
            >
              {title}
            </button>
          ))}
        </div>

        <details className="group rounded-2xl border border-line bg-surface px-4 py-3" open={form.startTime || form.endTime || form.notes ? true : undefined}>
          <summary className="flex cursor-pointer items-center justify-between text-sm font-medium">
            Time and notes
            <ChevronDown size={18} className="text-muted transition group-open:rotate-180" />
          </summary>
          <div className="mt-3 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Start" hint="Optional. On a day with two workouts, start time sets the order.">
                <input
                  type="time"
                  value={form.startTime}
                  onChange={(event) => update((current) => ({ ...current, startTime: event.target.value }))}
                  className={inputClass}
                />
              </Field>
              <Field label="End">
                <input
                  type="time"
                  value={form.endTime}
                  onChange={(event) => update((current) => ({ ...current, endTime: event.target.value }))}
                  className={inputClass}
                />
              </Field>
            </div>
            {duration ? <p className="text-sm text-muted">Duration {duration}</p> : null}
            <Field label="Notes">
              <textarea
                value={form.notes}
                onChange={(event) => update((current) => ({ ...current, notes: event.target.value }))}
                rows={3}
                className={`${inputClass} h-auto py-3`}
              />
            </Field>
          </div>
        </details>

        <Field label={`Body weight (${settings.weightUnit})`} hint="Saved in your body weight log for this date. Leave blank to keep an existing entry.">
          <input
            inputMode="decimal"
            value={form.bodyWeight}
            onChange={(event) => {
              bodyWeightTouched.current = true;
              const bodyWeight = event.target.value;
              update((current) => ({ ...current, bodyWeight }));
            }}
            placeholder="Optional"
            className={`${inputClass} tabular-nums`}
          />
        </Field>

        {form.exercises.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">
            Add an exercise to see your last session and log sets.
          </p>
        ) : (
          form.exercises.map((exercise, index) => (
            <ExerciseCard
              key={exercise.id}
              exercise={exercise}
              unit={settings.weightUnit}
              canMoveUp={index > 0}
              canMoveDown={index < form.exercises.length - 1}
              onMove={(direction) =>
                update((current) => {
                  const next = current.exercises.slice();
                  const target = index + direction;
                  const [item] = next.splice(index, 1);
                  if (!item || target < 0 || target >= next.length + 1) return current;
                  next.splice(target, 0, item);
                  return { ...current, exercises: next };
                })
              }
              onRemove={() => {
                const hasData = exercise.sets.some((set) => set.weight.trim() || set.reps.trim() || set.notes.trim());
                if (!hasData) {
                  update((current) => ({ ...current, exercises: current.exercises.filter((_, itemIndex) => itemIndex !== index) }));
                  return;
                }
                setRemoveIndex(index);
              }}
              onChange={(next) =>
                update((current) => ({
                  ...current,
                  exercises: current.exercises.map((item, itemIndex) => (itemIndex === index ? next : item)),
                }))
              }
            />
          ))
        )}

        <Button variant="secondary" className="w-full" onClick={() => setPickerOpen(true)}>
          <Plus size={18} /> Add exercise
        </Button>
      </div>

      <ExercisePicker
        open={pickerOpen}
        exercises={log.exercises}
        recent={recentExercises}
        allowCreate
        onClose={() => setPickerOpen(false)}
        onSelect={(exercise) => void addExercise(exercise)}
      />
      <ConfirmDialog
        open={confirmDelete}
        title="Delete workout?"
        message="This removes the workout and its sets from this device."
        confirmLabel="Delete"
        danger
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => void removeThisWorkout()}
      />
      <ConfirmDialog
        open={removeIndex !== null}
        title="Remove exercise?"
        message="The sets you entered for this exercise will be removed from the workout."
        confirmLabel="Remove"
        danger
        onClose={() => setRemoveIndex(null)}
        onConfirm={() => {
          if (removeIndex == null) return;
          const index = removeIndex;
          update((current) => ({ ...current, exercises: current.exercises.filter((_, itemIndex) => itemIndex !== index) }));
          setRemoveIndex(null);
        }}
      />
      <ConfirmDialog
        open={blocker.state === 'blocked'}
        title="Leave without saving?"
        message="This workout is already completed. Your latest edits will be discarded."
        confirmLabel="Discard edits"
        danger
        onClose={() => blocker.reset?.()}
        onConfirm={() => {
          if (form) clearEditorState(form.id);
          allowLeave.current = true;
          blocker.proceed?.();
        }}
      />
    </EditorShell>
  );
}

function ExerciseCard({
  exercise,
  unit,
  canMoveUp,
  canMoveDown,
  onMove,
  onRemove,
  onChange,
}: {
  exercise: ExerciseDraft;
  unit: WeightUnit;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
  onChange: (exercise: ExerciseDraft) => void;
}) {
  function updateSet(setId: string, recipe: (set: SetDraft) => SetDraft) {
    onChange({ ...exercise, sets: exercise.sets.map((set) => (set.id === setId ? recipe(set) : set)) });
  }

  return (
    <section className="rounded-2xl border border-line bg-surface p-3">
      <div className="flex items-start gap-2">
        <ExerciseThumb exercise={exercise} size={48} />
        <div className="min-w-0 flex-1 pt-0.5">
          <h2 className="truncate text-base font-semibold">{exercise.name}</h2>
          <p className="text-sm text-muted">
            {muscleLabel(exercise.muscleGroup)}
            {exercise.equipment ? ` · ${exercise.equipment}` : ''}
          </p>
        </div>
        <IconButton label="Move exercise up" disabled={!canMoveUp} onClick={() => onMove(-1)}>
          <ChevronUp size={18} />
        </IconButton>
        <IconButton label="Move exercise down" disabled={!canMoveDown} onClick={() => onMove(1)}>
          <ChevronDown size={18} />
        </IconButton>
        <IconButton label="Remove exercise" onClick={onRemove}>
          <Trash size={18} />
        </IconButton>
      </div>
      {exercise.previousLabel ? <p className="mt-2 text-sm leading-relaxed text-accent">{exercise.previousLabel}</p> : null}
      <div className="mt-3 space-y-3">
        {exercise.sets.map((set, index) => (
          <div key={set.id} className={`rounded-xl border border-line p-2 ${set.setType === 'warmup' ? 'bg-canvas' : ''}`}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => updateSet(set.id, (current) => ({ ...current, setType: nextSetType(current.setType) }))}
                className="h-10 rounded-xl px-3 text-sm font-medium text-ink"
              >
                Set {index + 1} · {SET_TYPE_LABELS[set.setType]}
              </button>
              <div className="flex">
                <IconButton
                  label="Duplicate set"
                  onClick={() => {
                    const copy: SetDraft = { ...set, id: crypto.randomUUID(), notes: '', showNotes: false };
                    const sets = exercise.sets.slice();
                    sets.splice(index + 1, 0, copy);
                    onChange({ ...exercise, sets });
                  }}
                >
                  <Copy size={16} />
                </IconButton>
                <IconButton
                  label="Delete set"
                  onClick={() => onChange({ ...exercise, sets: exercise.sets.filter((item) => item.id !== set.id) })}
                >
                  <Trash size={16} />
                </IconButton>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Stepper
                label={`Weight (${unit})`}
                value={set.weight}
                inputMode="decimal"
                onChange={(weight) => updateSet(set.id, (current) => ({ ...current, weight }))}
                onStep={(direction) => updateSet(set.id, (current) => ({ ...current, weight: stepWeight(current.weight, direction, unit) }))}
              />
              <Stepper
                label="Reps"
                value={set.reps}
                inputMode="numeric"
                onChange={(reps) => updateSet(set.id, (current) => ({ ...current, reps }))}
                onStep={(direction) => updateSet(set.id, (current) => ({ ...current, reps: stepReps(current.reps, direction) }))}
              />
            </div>
            {set.showNotes || set.notes ? (
              <input
                value={set.notes}
                onChange={(event) => updateSet(set.id, (current) => ({ ...current, notes: event.target.value, showNotes: true }))}
                placeholder="Set note"
                aria-label={`Note for set ${index + 1}`}
                className={`${inputClass} mt-2`}
              />
            ) : (
              <button
                type="button"
                onClick={() => updateSet(set.id, (current) => ({ ...current, showNotes: true }))}
                className="mt-2 px-1 text-sm font-medium text-muted"
              >
                Add note
              </button>
            )}
          </div>
        ))}
      </div>
      <Button
        variant="secondary"
        className="mt-3 w-full"
        onClick={() => {
          const last = exercise.sets[exercise.sets.length - 1];
          onChange({
            ...exercise,
            sets: [
              ...exercise.sets,
              last
                ? { ...last, id: crypto.randomUUID(), notes: '', showNotes: false }
                : emptySet(),
            ],
          });
        }}
      >
        <Plus size={18} /> Add set
      </Button>
    </section>
  );
}

function Stepper({
  label,
  value,
  inputMode,
  onChange,
  onStep,
}: {
  label: string;
  value: string;
  inputMode: 'decimal' | 'numeric';
  onChange: (value: string) => void;
  onStep: (direction: -1 | 1) => void;
}) {
  return (
    <div>
      <span className="mb-1 block text-xs font-medium text-muted">{label}</span>
      <div className="flex h-12 items-center rounded-xl border border-line bg-canvas">
        <button type="button" aria-label={`Decrease ${label}`} onClick={() => onStep(-1)} className="h-12 w-11 text-ink">
          <Minus size={16} className="mx-auto" />
        </button>
        <input
          inputMode={inputMode}
          enterKeyHint="done"
          autoComplete="off"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onFocus={(event) => {
            const target = event.currentTarget;
            window.setTimeout(() => target.scrollIntoView({ block: 'center', behavior: 'smooth' }), 280);
          }}
          className="h-12 min-w-0 flex-1 bg-transparent text-center text-base tabular-nums outline-none"
        />
        <button type="button" aria-label={`Increase ${label}`} onClick={() => onStep(1)} className="h-12 w-11 text-ink">
          <Plus size={16} className="mx-auto" />
        </button>
      </div>
    </div>
  );
}

function stepWeight(current: string, direction: -1 | 1, unit: WeightUnit): string {
  if (current.trim() === '' && direction < 0) return '';
  const parsed = current.trim() === '' ? 0 : Number(current);
  if (!Number.isFinite(parsed)) return current;
  const next = Math.max(0, Math.round((parsed + direction * weightStep(unit)) * 100) / 100);
  return String(next);
}

function stepReps(current: string, direction: -1 | 1): string {
  if (current.trim() === '' && direction < 0) return '';
  const parsed = current.trim() === '' ? 0 : Number(current);
  if (!Number.isInteger(parsed)) return current;
  const next = parsed + direction;
  if (next < 1) return '';
  return String(next);
}

function detailToForm(detail: WorkoutDetail, bodyWeight: string, unit: WeightUnit): FormState {
  return {
    id: detail.workout.id,
    date: detail.workout.date,
    title: detail.workout.title,
    notes: detail.workout.notes,
    startTime: detail.workout.startTime,
    endTime: detail.workout.endTime,
    status: detail.workout.status,
    createdAt: detail.workout.createdAt,
    updatedAt: detail.workout.updatedAt,
    bodyWeight,
    exercises: detail.exercises.map(({ entry, exercise, sets }) => ({
      id: entry.id,
      exerciseId: entry.exerciseId,
      name: exercise?.name ?? 'Unknown exercise',
      muscleGroup: exercise?.muscleGroup ?? 'other',
      equipment: exercise?.equipment ?? '',
      notes: entry.notes,
      previousLabel: null,
      sets: sets.map((set) => ({
        id: set.id,
        weight: weightForInput(set.weight, set.unit, unit),
        reps: String(set.reps),
        setType: set.setType,
        notes: set.notes,
        showNotes: set.notes.trim() !== '',
      })),
    })),
  };
}

async function withPrevious(form: FormState, unit: WeightUnit): Promise<FormState> {
  const exercises = await Promise.all(
    form.exercises.map(async (exercise) => {
      const previous = await findPreviousPerformance(exercise.exerciseId, form);
      return {
        ...exercise,
        previousLabel: previous ? formatPrevious(previous.date, previous.sets, unit) : null,
      };
    }),
  );
  return { ...form, exercises };
}

async function refreshLabels(
  form: FormState,
  unit: WeightUnit,
  setForm: (value: FormState | ((current: FormState | null) => FormState | null)) => void,
) {
  const labeled = await withPrevious(form, unit);
  setForm((current) => {
    if (!current || current.date !== form.date || current.startTime !== form.startTime) return current;
    return {
      ...current,
      exercises: current.exercises.map((exercise) => {
        const match = labeled.exercises.find((item) => item.id === exercise.id);
        return match ? { ...exercise, previousLabel: match.previousLabel } : exercise;
      }),
    };
  });
}
