import { useMemo, useState } from 'react';
import { saveExercise } from '../db/repository.ts';
import { MUSCLE_GROUP_OPTIONS, muscleLabel } from '../lib/labels.ts';
import type { Exercise, MuscleGroup } from '../types/models.ts';
import { ExerciseRow } from './ExerciseThumb.tsx';
import { Button, Field, inputClass, Sheet } from './ui.tsx';

export function ExercisePicker({
  open,
  ...props
}: {
  open: boolean;
  exercises: Exercise[];
  includeArchived?: boolean;
  recent?: Exercise[];
  onClose: () => void;
  onSelect: (exercise: Exercise) => void;
  allowCreate?: boolean;
}) {
  if (!open) return null;
  return <ExercisePickerPanel {...props} />;
}

function ExercisePickerPanel({
  exercises,
  includeArchived = false,
  recent = [],
  onClose,
  onSelect,
  allowCreate = false,
}: {
  exercises: Exercise[];
  includeArchived?: boolean;
  recent?: Exercise[];
  onClose: () => void;
  onSelect: (exercise: Exercise) => void;
  allowCreate?: boolean;
}) {
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState<MuscleGroup | 'all'>('all');
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [group, setGroup] = useState<MuscleGroup>('chest');
  const [equipment, setEquipment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return exercises
      .filter((exercise) => includeArchived || !exercise.archived)
      .filter((exercise) => muscle === 'all' || exercise.muscleGroup === muscle)
      .filter((exercise) => {
        const haystack = `${exercise.name} ${muscleLabel(exercise.muscleGroup)} ${exercise.equipment}`.toLowerCase();
        return haystack.includes(needle);
      })
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [exercises, includeArchived, muscle, query]);

  async function createExercise() {
    setSaving(true);
    setError(null);
    try {
      const created = await saveExercise({ name, muscleGroup: group, equipment, notes: '' });
      onSelect(created);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save that exercise.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet open title="Choose exercise" onClose={onClose}>
      <div className="space-y-3">
        <input
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search name, muscle, or equipment"
          aria-label="Search exercises"
          className={inputClass}
        />
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
          <FilterChip selected={muscle === 'all'} onClick={() => setMuscle('all')}>
            All
          </FilterChip>
          {MUSCLE_GROUP_OPTIONS.map((option) => (
            <FilterChip key={option.id} selected={muscle === option.id} onClick={() => setMuscle(option.id)}>
              {option.label}
            </FilterChip>
          ))}
        </div>
        {allowCreate ? (
          <button type="button" onClick={() => setCreating((value) => !value)} className="text-sm font-medium text-accent">
            {creating ? 'Hide new exercise' : 'Create custom exercise'}
          </button>
        ) : null}
        {creating ? (
          <div className="space-y-3 rounded-2xl border border-line bg-surface p-3">
            <Field label="Name">
              <input value={name} onChange={(event) => setName(event.target.value)} className={inputClass} />
            </Field>
            <Field label="Muscle group">
              <select value={group} onChange={(event) => setGroup(event.target.value as MuscleGroup)} className={inputClass}>
                {MUSCLE_GROUP_OPTIONS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Equipment">
              <input
                value={equipment}
                onChange={(event) => setEquipment(event.target.value)}
                placeholder="Barbell, dumbbell, machine"
                className={inputClass}
              />
            </Field>
            {error ? <p className="text-sm text-danger">{error}</p> : null}
            <Button className="w-full" onClick={() => void createExercise()} disabled={saving || name.trim() === ''}>
              Save and add
            </Button>
          </div>
        ) : null}
        {visible.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
            No exercises match that search.
          </p>
        ) : query.trim() || muscle !== 'all' ? (
          <ExerciseGroup title={muscle === 'all' ? 'Results' : muscleLabel(muscle)} exercises={visible} onSelect={onSelect} />
        ) : (
          <div className="space-y-4">
            {recent.length > 0 ? <ExerciseGroup title="Recent" exercises={recent} onSelect={onSelect} /> : null}
            {MUSCLE_GROUP_OPTIONS.map((option) => {
              const items = visible.filter((exercise) => exercise.muscleGroup === option.id);
              if (items.length === 0) return null;
              return <ExerciseGroup key={option.id} title={option.label} exercises={items} onSelect={onSelect} />;
            })}
          </div>
        )}
      </div>
    </Sheet>
  );
}

function ExerciseGroup({
  title,
  exercises,
  onSelect,
}: {
  title: string;
  exercises: Exercise[];
  onSelect: (exercise: Exercise) => void;
}) {
  return (
    <section>
      <h3 className="mb-1.5 px-1 text-sm font-semibold">{title}</h3>
      <div className="overflow-hidden rounded-2xl border border-line bg-surface">
        {exercises.map((exercise) => (
          <ExerciseRow
            key={`${title}-${exercise.id}`}
            exercise={exercise}
            trailing={exercise.archived ? 'Archived' : undefined}
            onSelect={() => onSelect(exercise)}
          />
        ))}
      </div>
    </section>
  );
}

function FilterChip({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: string;
}) {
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
