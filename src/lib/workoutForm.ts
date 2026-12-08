import type { MuscleGroup, SetType, WeightUnit, WorkoutSet, WorkoutStatus } from '../types/models.ts';
import { isValidDateString, isValidTimeString } from './dates.ts';
import { weightForInput } from './units.ts';

export interface SetDraft {
  id: string;
  weight: string;
  reps: string;
  setType: SetType;
  notes: string;
  showNotes: boolean;
}

export interface ExerciseDraft {
  id: string;
  exerciseId: string;
  name: string;
  muscleGroup: MuscleGroup;
  equipment: string;
  notes: string;
  previousLabel: string | null;
  sets: SetDraft[];
}

export interface FormState {
  id: string;
  date: string;
  title: string;
  notes: string;
  startTime: string;
  endTime: string;
  status: WorkoutStatus;
  createdAt: string;
  updatedAt: string;
  exercises: ExerciseDraft[];
  bodyWeight: string;
}

export interface SetInput {
  id: string;
  weight: number;
  unit: WeightUnit;
  reps: number;
  setType: SetType;
  notes: string;
}

export interface ExerciseInput {
  id: string;
  exerciseId: string;
  notes: string;
  sets: SetInput[];
}

export interface WorkoutInput {
  id: string;
  date: string;
  title: string;
  notes: string;
  startTime: string;
  endTime: string;
  status: WorkoutStatus;
  exercises: ExerciseInput[];
  bodyWeight: number | null;
  bodyWeightUnit: WeightUnit;
}

export function emptySet(): SetDraft {
  return {
    id: crypto.randomUUID(),
    weight: '',
    reps: '',
    setType: 'normal',
    notes: '',
    showNotes: false,
  };
}

export function parseWeight(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return parsed;
}

export function parseReps(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  return Number(trimmed);
}

export function setsFromPrevious(
  sets: Pick<WorkoutSet, 'weight' | 'unit' | 'reps' | 'setType'>[],
  unit: WeightUnit,
): SetDraft[] {
  if (sets.length === 0) return [emptySet()];
  return sets.map((set) => ({
    id: crypto.randomUUID(),
    weight: weightForInput(set.weight, set.unit, unit),
    reps: String(set.reps),
    setType: set.setType,
    notes: '',
    showNotes: false,
  }));
}

export function isEmptyForm(form: FormState): boolean {
  return (
    form.title.trim() === '' &&
    form.notes.trim() === '' &&
    form.startTime === '' &&
    form.endTime === '' &&
    form.bodyWeight.trim() === '' &&
    form.exercises.length === 0
  );
}

export function validateComplete(form: FormState): string | null {
  if (!isValidDateString(form.date)) return 'Choose a valid workout date.';
  if (!isValidTimeString(form.startTime)) return 'Start time is not valid.';
  if (!isValidTimeString(form.endTime)) return 'End time is not valid.';
  if (form.exercises.length === 0) return 'Add at least one exercise.';
  for (const exercise of form.exercises) {
    if (exercise.sets.length === 0) return `Add a set for ${exercise.name}.`;
    for (const set of exercise.sets) {
      if (parseWeight(set.weight) == null) {
        return `Enter a weight for ${exercise.name}. Use 0 for bodyweight.`;
      }
      const reps = parseReps(set.reps);
      if (reps == null || reps < 1) return `Enter reps for ${exercise.name}.`;
    }
  }
  if (form.bodyWeight.trim() && parseWeight(form.bodyWeight) == null) {
    return 'Body weight must be a positive number, or left blank.';
  }
  return null;
}

export function toWorkoutInput(form: FormState, status: WorkoutStatus, unit: WeightUnit): WorkoutInput {
  return {
    id: form.id,
    date: form.date,
    title: form.title,
    notes: form.notes,
    startTime: form.startTime,
    endTime: form.endTime,
    status,
    bodyWeight: form.bodyWeight.trim() ? parseWeight(form.bodyWeight) : null,
    bodyWeightUnit: unit,
    exercises: form.exercises.map((exercise) => ({
      id: exercise.id,
      exerciseId: exercise.exerciseId,
      notes: exercise.notes,
      sets: exercise.sets.flatMap((set) => {
        const weight = parseWeight(set.weight);
        const reps = parseReps(set.reps);
        if (weight == null || reps == null) return [];
        return [
          {
            id: set.id,
            weight,
            unit,
            reps,
            setType: set.setType,
            notes: set.notes,
          },
        ];
      }),
    })),
  };
}
