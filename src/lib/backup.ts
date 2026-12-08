import type {
  BodyWeightEntry,
  Exercise,
  Settings,
  WeightUnit,
  Workout,
  WorkoutExercise,
  WorkoutSet,
} from '../types/models.ts';
import { isValidDateString, isValidTimeString } from './dates.ts';
import { isMuscleGroup } from './labels.ts';

/** Bump this when the backup JSON shape changes, and migrate older files before parsing. */
export const APP_SCHEMA_VERSION = 1;
export const BACKUP_APP_ID = 'mahabali';

export type RestoreMode = 'merge' | 'replace';

export interface BackupData {
  exercises: Exercise[];
  workouts: Workout[];
  workoutExercises: WorkoutExercise[];
  sets: WorkoutSet[];
  bodyWeights: BodyWeightEntry[];
  settings: Settings;
}

export interface BackupFile {
  schemaVersion: number;
  app: typeof BACKUP_APP_ID;
  exportedAt: string;
  data: BackupData;
}

export interface RestoreCounts {
  added: number;
  updated: number;
  keptLocal: number;
}

export interface RestorePlan {
  mode: RestoreMode;
  exercises: Exercise[];
  workouts: Workout[];
  workoutExercises: WorkoutExercise[];
  sets: WorkoutSet[];
  bodyWeights: BodyWeightEntry[];
  /** Null means the local settings record should be left untouched. */
  settings: Settings | null;
  warnings: string[];
  counts: RestoreCounts;
}

export class BackupValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BackupValidationError';
  }
}

/**
 * Schema migration strategy:
 * parseBackup rejects files newer than APP_SCHEMA_VERSION.
 * When a future version is added, transform older `raw` objects into the
 * current shape here before the field checks run. Dexie schema changes stay
 * in src/db/db.ts as numbered version().upgrade() steps.
 */
export function parseBackup(input: unknown): BackupFile {
  if (!isRecord(input)) throw new BackupValidationError('This file is not a Mahabali backup.');
  const version = input.schemaVersion;
  if (typeof version !== 'number' || !Number.isInteger(version)) {
    throw new BackupValidationError('The backup is missing a schema version.');
  }
  if (version > APP_SCHEMA_VERSION) {
    throw new BackupValidationError(
      `This backup uses schema version ${version}. Update Mahabali before restoring it.`,
    );
  }
  if (version < 1) throw new BackupValidationError('This backup version is not supported.');
  if (input.app !== BACKUP_APP_ID) throw new BackupValidationError('This file is not a Mahabali backup.');
  const exportedAt = readTimestamp(input, 'exportedAt', 'Backup');
  const data = input.data;
  if (!isRecord(data)) throw new BackupValidationError('The backup is missing its data.');

  return {
    schemaVersion: APP_SCHEMA_VERSION,
    app: BACKUP_APP_ID,
    exportedAt,
    data: {
      exercises: readArray(data.exercises, 'exercises').map((item, index) => parseExercise(item, index)),
      workouts: readArray(data.workouts, 'workouts').map((item, index) => parseWorkout(item, index)),
      workoutExercises: readArray(data.workoutExercises, 'workoutExercises').map((item, index) =>
        parseWorkoutExercise(item, index),
      ),
      sets: readArray(data.sets, 'sets').map((item, index) => parseSet(item, index)),
      bodyWeights: readArray(data.bodyWeights, 'bodyWeights').map((item, index) => parseBodyWeight(item, index)),
      settings: parseSettings(data.settings),
    },
  };
}

export function planRestore(local: BackupData, incoming: BackupFile, mode: RestoreMode): RestorePlan {
  const warnings: string[] = [];
  const exercises = dedupe(incoming.data.exercises, 'exercise', warnings);
  const workouts = dedupe(incoming.data.workouts, 'workout', warnings);
  const workoutExercises = dedupe(incoming.data.workoutExercises, 'workout exercise', warnings);
  const sets = dedupe(incoming.data.sets, 'set', warnings);
  const bodyWeights = dedupe(incoming.data.bodyWeights, 'body weight entry', warnings);

  if (mode === 'replace') {
    return {
      mode,
      exercises,
      workouts,
      workoutExercises,
      sets,
      bodyWeights,
      settings: incoming.data.settings,
      warnings,
      counts: {
        added: exercises.length + workouts.length + workoutExercises.length + sets.length + bodyWeights.length,
        updated: 0,
        keptLocal: 0,
      },
    };
  }

  const exerciseMerge = mergeById(local.exercises, exercises);
  const workoutMerge = mergeById(local.workouts, workouts);
  const entryMerge = mergeById(local.workoutExercises, workoutExercises);
  const setMerge = mergeById(local.sets, sets);
  const bodyMerge = mergeById(local.bodyWeights, bodyWeights);
  const settingsAreNewer = incoming.data.settings.updatedAt > local.settings.updatedAt;

  return {
    mode,
    exercises: exerciseMerge.write,
    workouts: workoutMerge.write,
    workoutExercises: entryMerge.write,
    sets: setMerge.write,
    bodyWeights: bodyMerge.write,
    settings: settingsAreNewer ? incoming.data.settings : null,
    warnings,
    counts: {
      added: sumCounts([exerciseMerge, workoutMerge, entryMerge, setMerge, bodyMerge], 'added'),
      updated: sumCounts([exerciseMerge, workoutMerge, entryMerge, setMerge, bodyMerge], 'updated'),
      keptLocal: sumCounts([exerciseMerge, workoutMerge, entryMerge, setMerge, bodyMerge], 'keptLocal'),
    },
  };
}

function dedupe<T extends { id: string; updatedAt: string }>(items: T[], label: string, warnings: string[]): T[] {
  const map = new Map<string, T>();
  for (const item of items) {
    const previous = map.get(item.id);
    if (!previous) {
      map.set(item.id, item);
      continue;
    }
    warnings.push(`Duplicate ${label} “${item.id}” appeared more than once. The newer record was kept.`);
    if (previous.updatedAt <= item.updatedAt) map.set(item.id, item);
  }
  return [...map.values()];
}

interface MergeResult<T> {
  write: T[];
  added: number;
  updated: number;
  keptLocal: number;
}

function mergeById<T extends { id: string; updatedAt: string }>(local: T[], incoming: T[]): MergeResult<T> {
  const localById = new Map(local.map((item) => [item.id, item]));
  const write: T[] = [];
  let added = 0;
  let updated = 0;
  let keptLocal = 0;
  for (const item of incoming) {
    const existing = localById.get(item.id);
    if (!existing) {
      write.push(item);
      added += 1;
    } else if (item.updatedAt > existing.updatedAt) {
      write.push(item);
      updated += 1;
    } else {
      keptLocal += 1;
    }
  }
  return { write, added, updated, keptLocal };
}

function sumCounts(results: MergeResult<unknown>[], key: 'added' | 'updated' | 'keptLocal'): number {
  return results.reduce((sum, result) => sum + result[key], 0);
}

function parseExercise(value: unknown, index: number): Exercise {
  const record = expectRecord(value, `Exercise ${index + 1}`);
  const muscleGroup = readString(record, 'muscleGroup', `Exercise ${index + 1}`);
  if (!isMuscleGroup(muscleGroup)) {
    throw new BackupValidationError(`Exercise ${index + 1} has an unknown muscle group.`);
  }
  return {
    id: readId(record, `Exercise ${index + 1}`),
    name: readString(record, 'name', `Exercise ${index + 1}`),
    muscleGroup,
    equipment: readOptionalString(record, 'equipment'),
    notes: readOptionalString(record, 'notes'),
    isCustom: readBoolean(record, 'isCustom', `Exercise ${index + 1}`),
    archived: readBoolean(record, 'archived', `Exercise ${index + 1}`),
    createdAt: readTimestamp(record, 'createdAt', `Exercise ${index + 1}`),
    updatedAt: readTimestamp(record, 'updatedAt', `Exercise ${index + 1}`),
  };
}

function parseWorkout(value: unknown, index: number): Workout {
  const record = expectRecord(value, `Workout ${index + 1}`);
  const label = `Workout ${index + 1}`;
  const date = readString(record, 'date', label);
  if (!isValidDateString(date)) throw new BackupValidationError(`${label} has an invalid workout date.`);
  const status = readString(record, 'status', label);
  if (status !== 'draft' && status !== 'completed') {
    throw new BackupValidationError(`${label} has an invalid status.`);
  }
  const startTime = readOptionalString(record, 'startTime');
  const endTime = readOptionalString(record, 'endTime');
  if (!isValidTimeString(startTime) || !isValidTimeString(endTime)) {
    throw new BackupValidationError(`${label} has an invalid time.`);
  }
  const externalId = record.externalId;
  return {
    id: readId(record, label),
    date,
    title: readOptionalString(record, 'title'),
    notes: readOptionalString(record, 'notes'),
    startTime,
    endTime,
    status,
    source: typeof record.source === 'string' && record.source.trim() ? record.source : 'manual',
    externalId: typeof externalId === 'string' ? externalId : null,
    createdAt: readTimestamp(record, 'createdAt', label),
    updatedAt: readTimestamp(record, 'updatedAt', label),
  };
}

function parseWorkoutExercise(value: unknown, index: number): WorkoutExercise {
  const record = expectRecord(value, `Workout exercise ${index + 1}`);
  const label = `Workout exercise ${index + 1}`;
  return {
    id: readId(record, label),
    workoutId: readString(record, 'workoutId', label),
    exerciseId: readString(record, 'exerciseId', label),
    order: readOrder(record, label),
    notes: readOptionalString(record, 'notes'),
    createdAt: readTimestamp(record, 'createdAt', label),
    updatedAt: readTimestamp(record, 'updatedAt', label),
  };
}

function parseSet(value: unknown, index: number): WorkoutSet {
  const record = expectRecord(value, `Set ${index + 1}`);
  const label = `Set ${index + 1}`;
  const setType = readString(record, 'setType', label);
  if (setType !== 'normal' && setType !== 'warmup' && setType !== 'drop') {
    throw new BackupValidationError(`${label} has an invalid set type.`);
  }
  const reps = readNumber(record, 'reps', label);
  if (!Number.isInteger(reps) || reps < 0) throw new BackupValidationError(`${label} has invalid reps.`);
  return {
    id: readId(record, label),
    workoutExerciseId: readString(record, 'workoutExerciseId', label),
    order: readOrder(record, label),
    weight: readNumber(record, 'weight', label),
    unit: readUnit(record, label),
    reps,
    setType,
    notes: readOptionalString(record, 'notes'),
    createdAt: readTimestamp(record, 'createdAt', label),
    updatedAt: readTimestamp(record, 'updatedAt', label),
  };
}

function parseBodyWeight(value: unknown, index: number): BodyWeightEntry {
  const record = expectRecord(value, `Body weight ${index + 1}`);
  const label = `Body weight ${index + 1}`;
  const date = readString(record, 'date', label);
  if (!isValidDateString(date)) throw new BackupValidationError(`${label} has an invalid date.`);
  return {
    id: readId(record, label),
    date,
    weight: readNumber(record, 'weight', label),
    unit: readUnit(record, label),
    notes: readOptionalString(record, 'notes'),
    createdAt: readTimestamp(record, 'createdAt', label),
    updatedAt: readTimestamp(record, 'updatedAt', label),
  };
}

function parseSettings(value: unknown): Settings {
  const record = expectRecord(value, 'Settings');
  const theme = readString(record, 'theme', 'Settings');
  if (theme !== 'light' && theme !== 'dark' && theme !== 'system') {
    throw new BackupValidationError('Settings have an invalid theme.');
  }
  const status = record.lastBackupStatus;
  if (status !== null && status !== 'success' && status !== 'error' && status !== 'needs_auth') {
    throw new BackupValidationError('Settings have an invalid backup status.');
  }
  const lastBackupAt = record.lastBackupAt;
  return {
    id: 'settings',
    weightUnit: readUnit(record, 'Settings'),
    theme,
    autoBackup: readBoolean(record, 'autoBackup', 'Settings'),
    googleConnected: readBoolean(record, 'googleConnected', 'Settings'),
    lastBackupAt: typeof lastBackupAt === 'string' ? lastBackupAt : null,
    lastBackupStatus: status ?? null,
    lastBackupError: typeof record.lastBackupError === 'string' ? record.lastBackupError : null,
    createdAt: readTimestamp(record, 'createdAt', 'Settings'),
    updatedAt: readTimestamp(record, 'updatedAt', 'Settings'),
  };
}

function readUnit(record: Record<string, unknown>, label: string): WeightUnit {
  const unit = record.weightUnit ?? record.unit;
  if (unit !== 'kg' && unit !== 'lb') throw new BackupValidationError(`${label} has an invalid weight unit.`);
  return unit;
}

function readOrder(record: Record<string, unknown>, label: string): number {
  const order = readNumber(record, 'order', label);
  if (!Number.isInteger(order) || order < 0) throw new BackupValidationError(`${label} has an invalid order.`);
  return order;
}

function readNumber(record: Record<string, unknown>, key: string, label: string): number {
  const value = record[key];
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new BackupValidationError(`${label} has an invalid ${key}.`);
  }
  return value;
}

function readBoolean(record: Record<string, unknown>, key: string, label: string): boolean {
  const value = record[key];
  if (typeof value !== 'boolean') throw new BackupValidationError(`${label} is missing ${key}.`);
  return value;
}

function readId(record: Record<string, unknown>, label: string): string {
  return readString(record, 'id', label);
}

function readString(record: Record<string, unknown>, key: string, label: string): string {
  const value = record[key];
  if (typeof value !== 'string' || value.trim() === '') {
    throw new BackupValidationError(`${label} is missing ${key}.`);
  }
  return value;
}

function readOptionalString(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  return typeof value === 'string' ? value : '';
}

function readTimestamp(record: Record<string, unknown>, key: string, label: string): string {
  const value = readString(record, key, label);
  if (!Number.isFinite(Date.parse(value))) throw new BackupValidationError(`${label} has an invalid ${key}.`);
  return value;
}

function readArray(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value)) throw new BackupValidationError(`The backup is missing ${label}.`);
  return value;
}

function expectRecord(value: unknown, label: string): Record<string, unknown> {
  if (!isRecord(value)) throw new BackupValidationError(`${label} is not a valid record.`);
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function emptyBackupData(settings: Settings): BackupData {
  return {
    exercises: [],
    workouts: [],
    workoutExercises: [],
    sets: [],
    bodyWeights: [],
    settings,
  };
}
