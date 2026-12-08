/**
 * Stored records for Mahabali.
 *
 * Workout date is a local calendar day (YYYY-MM-DD). It is independent of
 * createdAt, which is the UTC instant the record was first saved. Historical
 * entries therefore sort by the day you trained, not the day you typed them in.
 *
 * `source` and `externalId` are the extension point for a future importer
 * (for example WHOOP). Sets, exercises, and workout dates do not need to change
 * to attach an external session id.
 */

export const MUSCLE_GROUPS = [
  'chest',
  'back',
  'shoulders',
  'biceps',
  'triceps',
  'legs',
  'glutes',
  'core',
  'other',
] as const;

export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export type WeightUnit = 'kg' | 'lb';

export type SetType = 'normal' | 'warmup' | 'drop';

export type WorkoutStatus = 'draft' | 'completed';

export type ThemePreference = 'light' | 'dark' | 'system';

export type BackupStatus = 'success' | 'error' | 'needs_auth';

export interface Exercise {
  id: string;
  name: string;
  muscleGroup: MuscleGroup;
  equipment: string;
  notes: string;
  isCustom: boolean;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Workout {
  id: string;
  /** Local calendar day the session happened. Not a timestamp. */
  date: string;
  title: string;
  notes: string;
  /** Local time HH:mm, or empty when unknown. */
  startTime: string;
  endTime: string;
  status: WorkoutStatus;
  source: string;
  externalId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkoutExercise {
  id: string;
  workoutId: string;
  exerciseId: string;
  order: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface WorkoutSet {
  id: string;
  workoutExerciseId: string;
  order: number;
  /** The number the user entered. Pair with `unit` so 135 lb stays 135 lb. */
  weight: number;
  unit: WeightUnit;
  reps: number;
  setType: SetType;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface BodyWeightEntry {
  id: string;
  date: string;
  weight: number;
  unit: WeightUnit;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface Settings {
  id: 'settings';
  weightUnit: WeightUnit;
  theme: ThemePreference;
  autoBackup: boolean;
  googleConnected: boolean;
  lastBackupAt: string | null;
  lastBackupStatus: BackupStatus | null;
  lastBackupError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MetaEntry {
  id: string;
  json: string;
  updatedAt: string;
}

export const SETTINGS_ID = 'settings' as const;
