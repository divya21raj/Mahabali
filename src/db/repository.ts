import { BUILTIN_EXERCISES } from '../data/builtins.ts';
import type { BackupData, BackupFile, RestoreMode, RestorePlan } from '../lib/backup.ts';
import { APP_SCHEMA_VERSION, BACKUP_APP_ID, parseBackup, planRestore } from '../lib/backup.ts';
import { isEarlierSession } from '../lib/dates.ts';
import { editorIsNewer, listEditorStates } from '../lib/editorStorage.ts';
import { isEmptyForm, toWorkoutInput, type WorkoutInput } from '../lib/workoutForm.ts';
import type {
  BodyWeightEntry,
  Exercise,
  MuscleGroup,
  Settings,
  WeightUnit,
  Workout,
  WorkoutExercise,
  WorkoutSet,
} from '../types/models.ts';
import { SETTINGS_ID } from '../types/models.ts';
import { db } from './db.ts';

const PRE_RESTORE_SNAPSHOT = 'preRestoreSnapshot';

export interface WorkoutDetail {
  workout: Workout;
  exercises: {
    entry: WorkoutExercise;
    exercise: Exercise | undefined;
    sets: WorkoutSet[];
  }[];
}

export interface PreviousPerformance {
  date: string;
  title: string;
  sets: WorkoutSet[];
}

export interface ExerciseDraftInput {
  id?: string;
  name: string;
  muscleGroup: MuscleGroup;
  equipment: string;
  notes: string;
}

export async function ensureBuiltinExercises(): Promise<void> {
  const ids = BUILTIN_EXERCISES.map((item) => item.id);
  const existing = await db.exercises.bulkGet(ids);
  const now = new Date().toISOString();
  const missing = BUILTIN_EXERCISES.filter((_, index) => !existing[index]).map((item) => builtinRecord(item, now));
  if (missing.length === 0) return;
  try {
    await db.exercises.bulkAdd(missing);
  } catch {
    const again = await db.exercises.bulkGet(ids);
    const stillMissing = BUILTIN_EXERCISES.filter((_, index) => !again[index]).map((item) => builtinRecord(item, now));
    if (stillMissing.length > 0) await db.exercises.bulkAdd(stillMissing);
  }
}

export async function ensureSettings(): Promise<Settings> {
  const existing = await db.settings.get(SETTINGS_ID);
  if (existing) return existing;
  const now = new Date().toISOString();
  const settings: Settings = {
    id: SETTINGS_ID,
    weightUnit: 'kg',
    theme: 'system',
    autoBackup: false,
    googleConnected: false,
    lastBackupAt: null,
    lastBackupStatus: null,
    lastBackupError: null,
    createdAt: now,
    updatedAt: now,
  };
  try {
    await db.settings.add(settings);
    return settings;
  } catch {
    const saved = await db.settings.get(SETTINGS_ID);
    if (saved) return saved;
    throw new Error('Could not save settings on this device.');
  }
}

export async function updateSettings(patch: Partial<Omit<Settings, 'id' | 'createdAt'>>): Promise<Settings> {
  const current = await ensureSettings();
  const next: Settings = {
    ...current,
    ...patch,
    id: SETTINGS_ID,
    createdAt: current.createdAt,
    updatedAt: new Date().toISOString(),
  };
  await db.settings.put(next);
  return next;
}

export async function loadBackupData(): Promise<BackupData> {
  const [exercises, workouts, workoutExercises, sets, bodyWeights, settings] = await Promise.all([
    db.exercises.toArray(),
    db.workouts.toArray(),
    db.workoutExercises.toArray(),
    db.sets.toArray(),
    db.bodyWeights.toArray(),
    ensureSettings(),
  ]);
  return { exercises, workouts, workoutExercises, sets, bodyWeights, settings };
}

export async function exportBackup(): Promise<BackupFile> {
  return {
    schemaVersion: APP_SCHEMA_VERSION,
    app: BACKUP_APP_ID,
    exportedAt: new Date().toISOString(),
    data: await loadBackupData(),
  };
}

export async function createDraftWorkout(date: string): Promise<Workout> {
  const now = new Date().toISOString();
  const workout: Workout = {
    id: crypto.randomUUID(),
    date,
    title: '',
    notes: '',
    startTime: '',
    endTime: '',
    status: 'draft',
    source: 'manual',
    externalId: null,
    createdAt: now,
    updatedAt: now,
  };
  await db.workouts.add(workout);
  return workout;
}

export async function getWorkoutDetail(id: string): Promise<WorkoutDetail | null> {
  const workout = await db.workouts.get(id);
  if (!workout) return null;
  const entries = (await db.workoutExercises.where('workoutId').equals(id).toArray()).sort(
    (a, b) => a.order - b.order,
  );
  const exercises = await Promise.all(
    entries.map(async (entry) => {
      const [exercise, sets] = await Promise.all([
        db.exercises.get(entry.exerciseId),
        db.sets.where('workoutExerciseId').equals(entry.id).toArray(),
      ]);
      sets.sort((a, b) => a.order - b.order);
      return { entry, exercise, sets };
    }),
  );
  return { workout, exercises };
}

export async function saveWorkout(input: WorkoutInput): Promise<void> {
  const now = new Date().toISOString();
  await db.transaction('rw', [db.workouts, db.workoutExercises, db.sets, db.bodyWeights], async () => {
    const existing = await db.workouts.get(input.id);
    const workout: Workout = {
      id: input.id,
      date: input.date,
      title: input.title.trim(),
      notes: input.notes.trim(),
      startTime: input.startTime,
      endTime: input.endTime,
      status: input.status,
      source: existing?.source ?? 'manual',
      externalId: existing?.externalId ?? null,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await db.workouts.put(workout);

    const existingEntries = await db.workoutExercises.where('workoutId').equals(input.id).toArray();
    const keepEntryIds = new Set(input.exercises.map((exercise) => exercise.id));
    const removedEntries = existingEntries.filter((entry) => !keepEntryIds.has(entry.id));
    if (removedEntries.length > 0) {
      await db.sets.where('workoutExerciseId').anyOf(removedEntries.map((entry) => entry.id)).delete();
      await db.workoutExercises.bulkDelete(removedEntries.map((entry) => entry.id));
    }

    for (const [index, exercise] of input.exercises.entries()) {
      const previous = existingEntries.find((entry) => entry.id === exercise.id);
      await db.workoutExercises.put({
        id: exercise.id,
        workoutId: input.id,
        exerciseId: exercise.exerciseId,
        order: index,
        notes: exercise.notes.trim(),
        createdAt: previous?.createdAt ?? now,
        updatedAt: now,
      });
      const existingSets = await db.sets.where('workoutExerciseId').equals(exercise.id).toArray();
      const keepSetIds = new Set(exercise.sets.map((set) => set.id));
      const removedSetIds = existingSets.filter((set) => !keepSetIds.has(set.id)).map((set) => set.id);
      if (removedSetIds.length > 0) await db.sets.bulkDelete(removedSetIds);
      for (const [setIndex, set] of exercise.sets.entries()) {
        const previousSet = existingSets.find((item) => item.id === set.id);
        const record: WorkoutSet = {
          id: set.id,
          workoutExerciseId: exercise.id,
          order: setIndex,
          weight: set.weight,
          unit: set.unit,
          reps: set.reps,
          setType: set.setType,
          notes: set.notes.trim(),
          createdAt: previousSet?.createdAt ?? now,
          updatedAt: now,
        };
        await db.sets.put(record);
      }
    }

    if (input.bodyWeight != null) {
      await upsertBodyWeightInTransaction(input.date, input.bodyWeight, input.bodyWeightUnit, now);
    }
  });
}

/**
 * Copy editor snapshots into IndexedDB when a phone closed the app before the
 * database write finished. localStorage is updated synchronously on each edit.
 */
export async function recoverEditorSnapshots(): Promise<void> {
  const settings = await ensureSettings();
  for (const stored of listEditorStates()) {
    if (isEmptyForm(stored.form)) continue;
    const existing = await db.workouts.get(stored.form.id);
    if (!editorIsNewer(stored.savedAt, existing?.updatedAt ?? null)) continue;
    const status = stored.form.status === 'completed' ? 'completed' : 'draft';
    await saveWorkout(toWorkoutInput(stored.form, status, settings.weightUnit));
  }
}

export async function deleteWorkout(id: string): Promise<void> {
  await db.transaction('rw', [db.workouts, db.workoutExercises, db.sets], async () => {
    const entries = await db.workoutExercises.where('workoutId').equals(id).toArray();
    const entryIds = entries.map((entry) => entry.id);
    if (entryIds.length > 0) {
      await db.sets.where('workoutExerciseId').anyOf(entryIds).delete();
      await db.workoutExercises.bulkDelete(entryIds);
    }
    await db.workouts.delete(id);
  });
}

export async function findPreviousPerformance(
  exerciseId: string,
  current: Pick<Workout, 'id' | 'date' | 'startTime' | 'createdAt'>,
): Promise<PreviousPerformance | null> {
  const entries = await db.workoutExercises.where('exerciseId').equals(exerciseId).toArray();
  if (entries.length === 0) return null;
  const workoutIds = [...new Set(entries.map((entry) => entry.workoutId))];
  const loaded = await db.workouts.bulkGet(workoutIds);
  const workoutById = new Map<string, Workout>();
  workoutIds.forEach((id, index) => {
    const workout = loaded[index];
    if (workout) workoutById.set(id, workout);
  });

  const candidates = entries.flatMap((entry) => {
    const workout = workoutById.get(entry.workoutId);
    if (!workout || workout.status !== 'completed' || workout.id === current.id) return [];
    if (!isEarlierSession(workout, current)) return [];
    return [{ entry, workout }];
  });
  candidates.sort((a, b) => {
    if (isEarlierSession(a.workout, b.workout)) return 1;
    if (isEarlierSession(b.workout, a.workout)) return -1;
    return 0;
  });
  const best = candidates[0];
  if (!best) return null;
  const sets = (await db.sets.where('workoutExerciseId').equals(best.entry.id).toArray()).sort(
    (a, b) => a.order - b.order,
  );
  return { date: best.workout.date, title: best.workout.title, sets };
}

export async function saveExercise(input: ExerciseDraftInput): Promise<Exercise> {
  const now = new Date().toISOString();
  const name = input.name.trim();
  if (!name) throw new Error('Enter an exercise name.');
  if (input.id) {
    const existing = await db.exercises.get(input.id);
    if (!existing) throw new Error('That exercise no longer exists.');
    const next: Exercise = {
      ...existing,
      name,
      muscleGroup: input.muscleGroup,
      equipment: input.equipment.trim(),
      notes: input.notes.trim(),
      updatedAt: now,
    };
    await db.exercises.put(next);
    return next;
  }
  const created: Exercise = {
    id: crypto.randomUUID(),
    name,
    muscleGroup: input.muscleGroup,
    equipment: input.equipment.trim(),
    notes: input.notes.trim(),
    isCustom: true,
    archived: false,
    createdAt: now,
    updatedAt: now,
  };
  await db.exercises.add(created);
  return created;
}

export async function setExerciseArchived(id: string, archived: boolean): Promise<void> {
  const existing = await db.exercises.get(id);
  if (!existing) return;
  await db.exercises.put({ ...existing, archived, updatedAt: new Date().toISOString() });
}

export async function deleteExercise(id: string): Promise<void> {
  const existing = await db.exercises.get(id);
  if (!existing) return;
  if (!existing.isCustom) throw new Error('Built-in exercises can be archived, not deleted.');
  const used = await db.workoutExercises.where('exerciseId').equals(id).count();
  if (used > 0) throw new Error('This exercise is in your history. Archive it instead of deleting it.');
  await db.exercises.delete(id);
}

export async function getBodyWeightOnDate(date: string): Promise<BodyWeightEntry | undefined> {
  const matches = await db.bodyWeights.where('date').equals(date).toArray();
  return matches.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
}

export async function upsertBodyWeight(date: string, weight: number, unit: WeightUnit, notes = ''): Promise<void> {
  const now = new Date().toISOString();
  await db.transaction('rw', db.bodyWeights, async () => {
    await upsertBodyWeightInTransaction(date, weight, unit, now, notes);
  });
}

export async function deleteBodyWeight(id: string): Promise<void> {
  await db.bodyWeights.delete(id);
}

export async function restoreBackup(file: BackupFile, mode: RestoreMode): Promise<RestorePlan> {
  const local = await loadBackupData();
  const plan = planRestore(local, file, mode);
  if (mode === 'replace') {
    const snapshot: BackupFile = {
      schemaVersion: APP_SCHEMA_VERSION,
      app: BACKUP_APP_ID,
      exportedAt: new Date().toISOString(),
      data: local,
    };
    await db.meta.put({
      id: PRE_RESTORE_SNAPSHOT,
      json: JSON.stringify(snapshot),
      updatedAt: snapshot.exportedAt,
    });
  }
  await applyPlan(plan);
  return plan;
}

export async function loadPreRestoreSnapshot(): Promise<BackupFile | null> {
  const row = await db.meta.get(PRE_RESTORE_SNAPSHOT);
  if (!row) return null;
  try {
    return parseBackup(JSON.parse(row.json));
  } catch {
    return null;
  }
}

export async function rememberSuccessfulBackup(file: BackupFile): Promise<void> {
  await db.meta.put({
    id: 'lastSuccessfulBackup',
    json: JSON.stringify(file),
    updatedAt: file.exportedAt,
  });
}

async function applyPlan(plan: RestorePlan): Promise<void> {
  await db.transaction(
    'rw',
    [db.exercises, db.workouts, db.workoutExercises, db.sets, db.bodyWeights, db.settings],
    async () => {
      if (plan.mode === 'replace') {
        await db.exercises.clear();
        await db.workouts.clear();
        await db.workoutExercises.clear();
        await db.sets.clear();
        await db.bodyWeights.clear();
        await db.settings.clear();
      }
      if (plan.exercises.length > 0) await db.exercises.bulkPut(plan.exercises);
      if (plan.workouts.length > 0) await db.workouts.bulkPut(plan.workouts);
      if (plan.workoutExercises.length > 0) await db.workoutExercises.bulkPut(plan.workoutExercises);
      if (plan.sets.length > 0) await db.sets.bulkPut(plan.sets);
      if (plan.bodyWeights.length > 0) await db.bodyWeights.bulkPut(plan.bodyWeights);
      if (plan.settings) await db.settings.put(plan.settings);
    },
  );
}

async function upsertBodyWeightInTransaction(
  date: string,
  weight: number,
  unit: WeightUnit,
  now: string,
  notes = '',
): Promise<void> {
  const matches = await db.bodyWeights.where('date').equals(date).toArray();
  const primary = matches.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  if (!primary) {
    await db.bodyWeights.add({
      id: crypto.randomUUID(),
      date,
      weight,
      unit,
      notes,
      createdAt: now,
      updatedAt: now,
    });
    return;
  }
  await db.bodyWeights.put({
    ...primary,
    weight,
    unit,
    notes: notes || primary.notes,
    updatedAt: now,
  });
  const extras = matches.filter((entry) => entry.id !== primary.id).map((entry) => entry.id);
  if (extras.length > 0) await db.bodyWeights.bulkDelete(extras);
}

function builtinRecord(item: (typeof BUILTIN_EXERCISES)[number], now: string): Exercise {
  return {
    id: item.id,
    name: item.name,
    muscleGroup: item.muscleGroup,
    equipment: item.equipment,
    notes: '',
    isCustom: false,
    archived: false,
    createdAt: now,
    updatedAt: now,
  };
}
