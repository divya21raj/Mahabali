import { MUSCLE_GROUPS, type MuscleGroup, type SetType } from '../types/models.ts';

export const MUSCLE_GROUP_OPTIONS: { id: MuscleGroup; label: string }[] = [
  { id: 'chest', label: 'Chest' },
  { id: 'back', label: 'Back' },
  { id: 'shoulders', label: 'Shoulders' },
  { id: 'biceps', label: 'Biceps' },
  { id: 'triceps', label: 'Triceps' },
  { id: 'legs', label: 'Legs' },
  { id: 'glutes', label: 'Glutes' },
  { id: 'core', label: 'Core' },
  { id: 'other', label: 'Other' },
];

export const SET_TYPE_LABELS: Record<SetType, string> = {
  normal: 'Normal',
  warmup: 'Warm-up',
  drop: 'Drop set',
};

export const WORKOUT_TITLE_SUGGESTIONS = ['Push', 'Pull', 'Legs', 'Upper', 'Lower', 'Full body'];

export function muscleLabel(id: MuscleGroup): string {
  return MUSCLE_GROUP_OPTIONS.find((option) => option.id === id)?.label ?? 'Other';
}

export function isMuscleGroup(value: string): value is MuscleGroup {
  return (MUSCLE_GROUPS as readonly string[]).includes(value);
}

export function nextSetType(value: SetType): SetType {
  if (value === 'normal') return 'warmup';
  if (value === 'warmup') return 'drop';
  return 'normal';
}
