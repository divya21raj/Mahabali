import Dexie, { type EntityTable } from 'dexie';
import type { BodyWeightEntry, Exercise, MetaEntry, Settings, Workout, WorkoutExercise, WorkoutSet } from '../types/models.ts';

/**
 * IndexedDB schema. Add a new this.version(n).stores(...).upgrade(...) when
 * the stored shape changes, and bump APP_SCHEMA_VERSION in src/lib/backup.ts
 * if exported JSON changes too.
 *
 * Version 1 is the initial workout, exercise, set, body-weight, and settings model.
 */
export class MahabaliDB extends Dexie {
  exercises!: EntityTable<Exercise, 'id'>;
  workouts!: EntityTable<Workout, 'id'>;
  workoutExercises!: EntityTable<WorkoutExercise, 'id'>;
  sets!: EntityTable<WorkoutSet, 'id'>;
  bodyWeights!: EntityTable<BodyWeightEntry, 'id'>;
  settings!: EntityTable<Settings, 'id'>;
  meta!: EntityTable<MetaEntry, 'id'>;

  constructor() {
    super('mahabali');
    this.version(1).stores({
      exercises: 'id, muscleGroup, archived',
      workouts: 'id, date, status',
      workoutExercises: 'id, workoutId, exerciseId',
      sets: 'id, workoutExerciseId',
      bodyWeights: 'id, date',
      settings: 'id',
      meta: 'id',
    });
  }
}

export const db = new MahabaliDB();

export async function openDatabase(): Promise<void> {
  try {
    await db.open();
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      void navigator.storage.persist();
    }
  } catch {
    throw new Error(
      'This browser could not open local storage. Workouts stay on this device, so Mahabali needs IndexedDB. Private browsing can block it.',
    );
  }
}
