import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { summarizeWorkouts } from '../lib/metrics.ts';
import type { WorkoutInput } from '../lib/workoutForm.ts';
import { db } from './db.ts';
import {
  ensureBuiltinExercises,
  exportBackup,
  findPreviousPerformance,
  getWorkoutDetail,
  loadBackupData,
  restoreBackup,
  saveWorkout,
  upsertBodyWeight,
} from './repository.ts';

function input(overrides: Partial<WorkoutInput> & Pick<WorkoutInput, 'id' | 'date'>): WorkoutInput {
  return {
    title: '',
    notes: '',
    startTime: '',
    endTime: '',
    status: 'completed',
    exercises: [],
    bodyWeight: null,
    bodyWeightUnit: 'kg',
    ...overrides,
  };
}

describe('workout storage', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    await ensureBuiltinExercises();
  });

  it('sorts and recalls history by workout date, not by when the record was created', async () => {
    await saveWorkout(
      input({
        id: 'feb',
        date: '2024-02-01',
        title: 'February',
        exercises: [
          {
            id: 'feb-bench',
            exerciseId: 'builtin_bench_press',
            notes: '',
            sets: [{ id: 'feb-set', weight: 80, unit: 'kg', reps: 5, setType: 'normal', notes: '' }],
          },
        ],
      }),
    );
    await saveWorkout(
      input({
        id: 'jan',
        date: '2024-01-15',
        title: 'January',
        exercises: [
          {
            id: 'jan-bench',
            exerciseId: 'builtin_bench_press',
            notes: '',
            sets: [
              { id: 'jan-1', weight: 60, unit: 'kg', reps: 8, setType: 'normal', notes: '' },
              { id: 'jan-2', weight: 60, unit: 'kg', reps: 8, setType: 'normal', notes: '' },
              { id: 'jan-3', weight: 60, unit: 'kg', reps: 7, setType: 'normal', notes: '' },
            ],
          },
        ],
      }),
    );

    const summaries = summarizeWorkouts(await trainingLog());
    expect(summaries.map((item) => item.date)).toEqual(['2024-02-01', '2024-01-15']);

    const previous = await findPreviousPerformance('builtin_bench_press', {
      id: 'march',
      date: '2024-03-01',
      startTime: '',
      createdAt: '2024-03-02T00:00:00.000Z',
    });
    expect(previous?.date).toBe('2024-02-01');

    const beforeFebruary = await findPreviousPerformance('builtin_bench_press', {
      id: 'mid',
      date: '2024-01-20',
      startTime: '',
      createdAt: '2024-06-01T00:00:00.000Z',
    });
    expect(beforeFebruary?.date).toBe('2024-01-15');
    expect(beforeFebruary?.sets.map((set) => set.reps)).toEqual([8, 8, 7]);
  });

  it('keeps createdAt when a past workout is edited and ignores warm-ups in volume', async () => {
    await saveWorkout(
      input({
        id: 'legs',
        date: '2020-05-01',
        title: 'Legs',
        exercises: [
          {
            id: 'squat',
            exerciseId: 'builtin_back_squat',
            notes: '',
            sets: [
              { id: 'warm', weight: 60, unit: 'kg', reps: 10, setType: 'warmup', notes: '' },
              { id: 'work', weight: 100, unit: 'kg', reps: 5, setType: 'normal', notes: '' },
            ],
          },
        ],
      }),
    );
    const createdAt = (await getWorkoutDetail('legs'))?.workout.createdAt;
    await saveWorkout(
      input({
        id: 'legs',
        date: '2020-05-01',
        title: 'Legs updated',
        exercises: [
          {
            id: 'squat',
            exerciseId: 'builtin_back_squat',
            notes: '',
            sets: [{ id: 'work', weight: 110, unit: 'kg', reps: 3, setType: 'normal', notes: '' }],
          },
        ],
      }),
    );
    const detail = await getWorkoutDetail('legs');
    expect(detail?.workout.title).toBe('Legs updated');
    expect(detail?.workout.createdAt).toBe(createdAt);
    expect(detail?.exercises[0]?.sets).toHaveLength(1);
    const summary = summarizeWorkouts(await trainingLog()).find((item) => item.id === 'legs');
    expect(summary?.volumeKg).toBe(110 * 3);
    expect(summary?.workingSets).toBe(1);
    expect(summary?.totalSets).toBe(1);
  });

  it('merges by id and can put back the snapshot taken before a replace', async () => {
    await saveWorkout(input({ id: 'keep', date: '2024-04-01', title: 'Keep me' }));
    const exported = await exportBackup();
    exported.data.workouts.push({
      ...exported.data.workouts[0]!,
      id: 'incoming',
      title: 'From file',
      date: '2024-04-02',
    });
    const first = await restoreBackup(exported, 'merge');
    expect(first.counts.added).toBeGreaterThan(0);
    const afterMerge = await db.workouts.toArray();
    expect(afterMerge.map((workout) => workout.id).sort()).toEqual(['incoming', 'keep']);

    const replacement = await exportBackup();
    replacement.data.workouts = replacement.data.workouts.filter((workout) => workout.id === 'incoming');
    await restoreBackup(replacement, 'replace');
    expect((await db.workouts.toArray()).map((workout) => workout.id)).toEqual(['incoming']);

    const snapshot = await import('./repository.ts').then((module) => module.loadPreRestoreSnapshot());
    expect(snapshot?.data.workouts.some((workout) => workout.id === 'keep')).toBe(true);
    if (!snapshot) throw new Error('missing snapshot');
    await restoreBackup(snapshot, 'merge');
    expect((await db.workouts.toArray()).map((workout) => workout.id).sort()).toEqual(['incoming', 'keep']);
  });

  it('stores one body weight per date', async () => {
    await upsertBodyWeight('2024-01-01', 80, 'kg');
    await upsertBodyWeight('2024-01-01', 79.4, 'kg');
    const entries = await db.bodyWeights.where('date').equals('2024-01-01').toArray();
    expect(entries).toHaveLength(1);
    expect(entries[0]?.weight).toBe(79.4);
  });

  it('does not replace a builtin exercise that already exists', async () => {
    const before = await db.exercises.get('builtin_bench_press');
    await db.exercises.update('builtin_bench_press', { name: 'My bench', updatedAt: '2024-08-01T00:00:00.000Z' });
    await ensureBuiltinExercises();
    expect((await db.exercises.get('builtin_bench_press'))?.name).toBe('My bench');
    expect(before?.id).toBe('builtin_bench_press');
  });
});

async function trainingLog() {
  const data = await loadBackupData();
  return {
    workouts: data.workouts,
    entries: data.workoutExercises,
    sets: data.sets,
    exercises: data.exercises,
    bodyWeights: data.bodyWeights,
  };
}
