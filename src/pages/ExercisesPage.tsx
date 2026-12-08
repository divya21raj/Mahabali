import { useMemo, useState } from 'react';
import { useTraining, useToast } from '../context/appState.tsx';
import { deleteExercise, saveExercise, setExerciseArchived, type ExerciseDraftInput } from '../db/repository.ts';
import { errorMessage } from '../lib/errors.ts';
import { MUSCLE_GROUP_OPTIONS, muscleLabel } from '../lib/labels.ts';
import type { Exercise, MuscleGroup } from '../types/models.ts';
import { ExerciseRow } from '../components/ExerciseThumb.tsx';
import { Button, ConfirmDialog, EmptyState, Field, inputClass, Segmented, Sheet } from '../components/ui.tsx';

export function ExercisesPage() {
  const { log } = useTraining();
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState<MuscleGroup | 'all'>('all');
  const [showArchived, setShowArchived] = useState(false);
  const [draft, setDraft] = useState<ExerciseDraftInput | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Exercise | null>(null);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return log.exercises
      .filter((exercise) => (showArchived ? exercise.archived : !exercise.archived))
      .filter((exercise) => muscle === 'all' || exercise.muscleGroup === muscle)
      .filter((exercise) => {
        const haystack = `${exercise.name} ${muscleLabel(exercise.muscleGroup)} ${exercise.equipment}`.toLowerCase();
        return haystack.includes(needle);
      })
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [log.exercises, muscle, query, showArchived]);

  const usage = (id: string) => log.entries.filter((entry) => entry.exerciseId === id).length;

  function openExercise(exercise: Exercise) {
    setDraft({
      id: exercise.id,
      name: exercise.name,
      muscleGroup: exercise.muscleGroup,
      equipment: exercise.equipment,
      notes: exercise.notes,
    });
  }

  async function save() {
    if (!draft) return;
    try {
      await saveExercise(draft);
      toast(draft.id ? 'Exercise updated' : 'Exercise added');
      setDraft(null);
    } catch (error) {
      toast(errorMessage(error, 'Could not save the exercise.'));
    }
  }

  async function toggleArchive() {
    if (!draft?.id) return;
    const exercise = log.exercises.find((item) => item.id === draft.id);
    if (!exercise) return;
    await setExerciseArchived(exercise.id, !exercise.archived);
    toast(exercise.archived ? 'Exercise restored' : 'Exercise archived');
    setDraft(null);
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    try {
      await deleteExercise(pendingDelete.id);
      toast('Exercise deleted');
      setDraft(null);
    } catch (error) {
      toast(errorMessage(error, 'Could not delete the exercise.'));
    } finally {
      setPendingDelete(null);
    }
  }

  return (
    <div className="space-y-4 pb-4">
      <Button
        className="w-full"
        onClick={() => setDraft({ name: '', muscleGroup: 'chest', equipment: '', notes: '' })}
      >
        Add custom exercise
      </Button>
      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search name, muscle, or equipment"
        aria-label="Search exercises"
        className={inputClass}
      />
      <Segmented
        label="Exercise library"
        value={showArchived ? 'archived' : 'active'}
        onChange={(value) => setShowArchived(value === 'archived')}
        options={[
          { id: 'active', label: 'Active' },
          { id: 'archived', label: 'Archived' },
        ]}
      />
      <div className="no-scrollbar flex gap-2 overflow-x-auto">
        <Chip selected={muscle === 'all'} onClick={() => setMuscle('all')}>
          All
        </Chip>
        {MUSCLE_GROUP_OPTIONS.map((option) => (
          <Chip key={option.id} selected={muscle === option.id} onClick={() => setMuscle(option.id)}>
            {option.label}
          </Chip>
        ))}
      </div>

      {visible.length === 0 ? (
        <EmptyState
          title={showArchived ? 'No archived exercises' : 'No exercises found'}
          message="Search by name, muscle, or equipment. Archived exercises stay in old workouts."
        />
      ) : query.trim() || muscle !== 'all' ? (
        <div className="overflow-hidden rounded-2xl border border-line bg-surface">
          {visible.map((exercise) => (
            <ExerciseRow
              key={exercise.id}
              exercise={exercise}
              trailing={exercise.isCustom ? 'Custom' : undefined}
              onSelect={() => openExercise(exercise)}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {MUSCLE_GROUP_OPTIONS.map((option) => {
            const items = visible.filter((exercise) => exercise.muscleGroup === option.id);
            if (items.length === 0) return null;
            return (
              <section key={option.id}>
                <h2 className="mb-1.5 px-1 text-sm font-semibold">{option.label}</h2>
                <div className="overflow-hidden rounded-2xl border border-line bg-surface">
                  {items.map((exercise) => (
                    <ExerciseRow
                      key={exercise.id}
                      exercise={exercise}
                      trailing={exercise.isCustom ? 'Custom' : undefined}
                      onSelect={() => openExercise(exercise)}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      <Sheet open={draft !== null} title={draft?.id ? 'Edit exercise' : 'New exercise'} onClose={() => setDraft(null)}>
        {draft ? (
          <ExerciseEditor
            draft={draft}
            used={draft.id ? usage(draft.id) : 0}
            archived={Boolean(draft.id && log.exercises.find((item) => item.id === draft.id)?.archived)}
            custom={Boolean(draft.id && log.exercises.find((item) => item.id === draft.id)?.isCustom)}
            onChange={setDraft}
            onSave={() => void save()}
            onArchive={() => void toggleArchive()}
            onDelete={() => {
              const exercise = log.exercises.find((item) => item.id === draft.id);
              if (exercise) setPendingDelete(exercise);
            }}
          />
        ) : null}
      </Sheet>
      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete exercise?"
        message="This only works for a custom exercise that has never been used. History keeps exercises that already appear in workouts."
        confirmLabel="Delete"
        danger
        onClose={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}

function ExerciseEditor({
  draft,
  used,
  archived,
  custom,
  onChange,
  onSave,
  onArchive,
  onDelete,
}: {
  draft: ExerciseDraftInput;
  used: number;
  archived: boolean;
  custom: boolean;
  onChange: (draft: ExerciseDraftInput) => void;
  onSave: () => void;
  onArchive: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="space-y-4">
      <Field label="Name">
        <input value={draft.name} onChange={(event) => onChange({ ...draft, name: event.target.value })} className={inputClass} />
      </Field>
      <Field label="Muscle group">
        <select
          value={draft.muscleGroup}
          onChange={(event) => onChange({ ...draft, muscleGroup: event.target.value as MuscleGroup })}
          className={inputClass}
        >
          {MUSCLE_GROUP_OPTIONS.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Equipment">
        <input
          value={draft.equipment}
          onChange={(event) => onChange({ ...draft, equipment: event.target.value })}
          placeholder="Barbell, dumbbell, machine"
          className={inputClass}
        />
      </Field>
      <Field label="Notes">
        <textarea
          value={draft.notes}
          onChange={(event) => onChange({ ...draft, notes: event.target.value })}
          rows={3}
          className={`${inputClass} h-auto py-3`}
        />
      </Field>
      <p className="text-xs leading-relaxed text-muted">
        Renaming keeps old workouts attached to this exercise. {used > 0 ? `Used in ${used} workout ${used === 1 ? 'entry' : 'entries'}.` : 'Not used in a workout yet.'}
      </p>
      <Button className="w-full" onClick={onSave} disabled={draft.name.trim() === ''}>
        Save exercise
      </Button>
      {draft.id ? (
        <Button variant="secondary" className="w-full" onClick={onArchive}>
          {archived ? 'Unarchive' : 'Archive'}
        </Button>
      ) : null}
      {custom && used === 0 ? (
        <Button variant="danger" className="w-full" onClick={onDelete}>
          Delete exercise
        </Button>
      ) : null}
    </div>
  );
}

function Chip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`h-11 shrink-0 rounded-full px-3.5 text-sm font-medium ${selected ? 'bg-ink text-canvas' : 'border border-line bg-surface text-muted'}`}
    >
      {children}
    </button>
  );
}
