import { describe, expect, it } from 'vitest';
import type { Settings } from '../types/models.ts';
import { parseBackup, planRestore, type BackupData, type BackupFile } from './backup.ts';

const now = '2024-06-01T00:00:00.000Z';
const later = '2024-07-01T00:00:00.000Z';

function settings(updatedAt = now): Settings {
  return {
    id: 'settings',
    weightUnit: 'kg',
    theme: 'system',
    autoBackup: false,
    googleConnected: false,
    lastBackupAt: null,
    lastBackupStatus: null,
    lastBackupError: null,
    createdAt: now,
    updatedAt,
  };
}

function backup(data: Partial<BackupData> = {}, exportedAt = later): BackupFile {
  return {
    schemaVersion: 1,
    app: 'mahabali',
    exportedAt,
    data: {
      exercises: [],
      workouts: [],
      workoutExercises: [],
      sets: [],
      bodyWeights: [],
      settings: settings(),
      ...data,
    },
  };
}

describe('backup files', () => {
  it('rejects a newer schema and a file from another app', () => {
    expect(() => parseBackup({ ...backup(), schemaVersion: 99 })).toThrow(/Update Mahabali/);
    expect(() => parseBackup({ ...backup(), app: 'other' })).toThrow(/not a Mahabali backup/);
  });

  it('keeps the newer copy of a duplicate id and does not overwrite a newer local record', () => {
    const localWorkout = {
      id: 'w1',
      date: '2024-01-01',
      title: 'Local',
      notes: '',
      startTime: '',
      endTime: '',
      status: 'completed' as const,
      source: 'manual',
      externalId: null,
      createdAt: now,
      updatedAt: later,
    };
    const localOnly = { ...localWorkout, id: 'local-only', title: 'Only here', updatedAt: now };
    const local: BackupData = {
      exercises: [],
      workouts: [localWorkout, localOnly],
      workoutExercises: [],
      sets: [],
      bodyWeights: [],
      settings: settings(later),
    };
    const file = parseBackup(
      backup({
        workouts: [
          { ...localWorkout, title: 'Older cloud', updatedAt: now },
          { ...localWorkout, title: 'Newer cloud', updatedAt: '2024-08-01T00:00:00.000Z' },
          { ...localWorkout, id: 'cloud-only', title: 'From cloud', updatedAt: now },
        ],
      }),
    );
    const plan = planRestore(local, file, 'merge');
    expect(plan.workouts.map((workout) => workout.id).sort()).toEqual(['cloud-only', 'w1']);
    expect(plan.workouts.find((workout) => workout.id === 'w1')?.title).toBe('Newer cloud');
    expect(plan.workouts.some((workout) => workout.id === 'local-only')).toBe(false);
    expect(plan.settings).toBeNull();
    expect(plan.warnings.some((warning) => warning.includes('Duplicate'))).toBe(true);
  });

  it('replace returns only the incoming records', () => {
    const local: BackupData = {
      exercises: [],
      workouts: [],
      workoutExercises: [],
      sets: [],
      bodyWeights: [],
      settings: settings(),
    };
    const file = parseBackup(backup());
    const plan = planRestore(local, file, 'replace');
    expect(plan.workouts).toEqual([]);
    expect(plan.settings?.id).toBe('settings');
  });
});
