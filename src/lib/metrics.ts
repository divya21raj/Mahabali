import type {
  BodyWeightEntry,
  Exercise,
  MuscleGroup,
  SetType,
  WeightUnit,
  Workout,
  WorkoutExercise,
  WorkoutSet,
} from '../types/models.ts';
import {
  addDays,
  compareSessionsDesc,
  durationMinutes,
  enumerateMonths,
  enumerateWeeks,
  isEarlierSession,
  type SessionStamp,
} from './dates.ts';
import { formatPerformance } from './format.ts';
import { muscleLabel } from './labels.ts';
import { toKilograms } from './units.ts';

/**
 * Epley estimate: weight × (1 + reps / 30).
 * A one-rep set is the load that was lifted, so it is not labeled as an estimate.
 * Callers skip warm-up sets.
 */
export const EPLEY_DESCRIPTION =
  'Estimated 1RM uses the Epley formula: weight × (1 + reps ÷ 30). A 1-rep set is the weight you lifted, not an estimate. Warm-up sets are excluded.';

export interface OneRepMax {
  value: number;
  estimated: boolean;
}

export function epleyOneRepMax(weight: number, reps: number): OneRepMax | null {
  if (!(weight > 0) || !Number.isInteger(reps) || reps < 1) return null;
  if (reps === 1) return { value: weight, estimated: false };
  return { value: weight * (1 + reps / 30), estimated: true };
}

export function isWorkingSet(setType: SetType): boolean {
  return setType !== 'warmup';
}

export function setVolumeKg(set: Pick<WorkoutSet, 'weight' | 'unit' | 'reps' | 'setType'>): number {
  if (!isWorkingSet(set.setType)) return 0;
  return toKilograms(set.weight, set.unit) * set.reps;
}

export interface TrainingLog {
  workouts: Workout[];
  entries: WorkoutExercise[];
  sets: WorkoutSet[];
  exercises: Exercise[];
  bodyWeights: BodyWeightEntry[];
}

export interface WorkoutSummary extends SessionStamp {
  id: string;
  title: string;
  notes: string;
  status: Workout['status'];
  endTime: string;
  updatedAt: string;
  exerciseNames: string[];
  totalSets: number;
  workingSets: number;
  volumeKg: number;
  durationMinutes: number | null;
}

export interface ExerciseSession extends SessionStamp {
  workoutId: string;
  title: string;
  bestWeightKg: number;
  bestReps: number;
  bestE1rmKg: number | null;
  e1rmWeightKg: number | null;
  e1rmReps: number | null;
  actualOneRepMax: boolean;
  volumeKg: number;
  workingSetCount: number;
  summary: string;
}

export interface WeightMark {
  weightKg: number;
  reps: number;
  date: string;
}

export interface E1rmMark {
  e1rmKg: number;
  weightKg: number;
  reps: number;
  date: string;
  actual: boolean;
}

export interface ExerciseProgress {
  sessions: ExerciseSession[];
  bestWeight: WeightMark | null;
  bestE1rm: E1rmMark | null;
}

export interface TimeBucket {
  start: string;
  volumeKg: number;
  workouts: number;
}

export interface MuscleVolume {
  muscleGroup: MuscleGroup;
  label: string;
  sets: number;
  volumeKg: number;
}

export interface BodyWeightPoint {
  id: string;
  date: string;
  weight: number;
  unit: WeightUnit;
}

export function summarizeWorkouts(log: TrainingLog): WorkoutSummary[] {
  const exerciseNames = new Map(log.exercises.map((exercise) => [exercise.id, exercise.name]));
  const entriesByWorkout = groupBy(log.entries, (entry) => entry.workoutId);
  const setsByEntry = groupBy(log.sets, (set) => set.workoutExerciseId);

  const summaries = log.workouts.map((workout) => {
    const entries = (entriesByWorkout.get(workout.id) ?? []).slice().sort((a, b) => a.order - b.order);
    let totalSets = 0;
    let workingSets = 0;
    let volumeKg = 0;
    const names: string[] = [];
    for (const entry of entries) {
      names.push(exerciseNames.get(entry.exerciseId) ?? 'Unknown exercise');
      const sets = (setsByEntry.get(entry.id) ?? []).slice().sort((a, b) => a.order - b.order);
      totalSets += sets.length;
      for (const set of sets) {
        if (!isWorkingSet(set.setType)) continue;
        workingSets += 1;
        volumeKg += setVolumeKg(set);
      }
    }
    return {
      id: workout.id,
      date: workout.date,
      title: workout.title,
      notes: workout.notes,
      status: workout.status,
      startTime: workout.startTime,
      endTime: workout.endTime,
      createdAt: workout.createdAt,
      updatedAt: workout.updatedAt,
      exerciseNames: names,
      totalSets,
      workingSets,
      volumeKg,
      durationMinutes: durationMinutes(workout.startTime, workout.endTime),
    };
  });

  summaries.sort(compareSessionsDesc);
  return summaries;
}

export function buildExerciseProgress(log: TrainingLog, exerciseId: string, unit: WeightUnit): ExerciseProgress {
  const workoutById = new Map(log.workouts.map((workout) => [workout.id, workout]));
  const setsByEntry = groupBy(log.sets, (set) => set.workoutExerciseId);
  const sessions: ExerciseSession[] = [];

  for (const entry of log.entries) {
    if (entry.exerciseId !== exerciseId) continue;
    const workout = workoutById.get(entry.workoutId);
    if (!workout || workout.status !== 'completed') continue;
    const sets = (setsByEntry.get(entry.id) ?? []).slice().sort((a, b) => a.order - b.order);
    const working = sets.filter((set) => isWorkingSet(set.setType));
    let bestWeightKg = 0;
    let bestReps = 0;
    let bestE1rmKg = 0;
    let e1rmWeightKg = 0;
    let e1rmReps = 0;
    let actual = false;
    let hasE1rm = false;
    let volumeKg = 0;

    for (const set of working) {
      const weightKg = toKilograms(set.weight, set.unit);
      volumeKg += weightKg * set.reps;
      if (weightKg > bestWeightKg || (weightKg === bestWeightKg && set.reps > bestReps)) {
        bestWeightKg = weightKg;
        bestReps = set.reps;
      }
      const estimate = epleyOneRepMax(weightKg, set.reps);
      if (estimate && (!hasE1rm || estimate.value > bestE1rmKg)) {
        hasE1rm = true;
        bestE1rmKg = estimate.value;
        e1rmWeightKg = weightKg;
        e1rmReps = set.reps;
        actual = !estimate.estimated;
      }
    }

    sessions.push({
      workoutId: workout.id,
      date: workout.date,
      startTime: workout.startTime,
      createdAt: workout.createdAt,
      title: workout.title,
      bestWeightKg,
      bestReps,
      bestE1rmKg: hasE1rm ? bestE1rmKg : null,
      e1rmWeightKg: hasE1rm ? e1rmWeightKg : null,
      e1rmReps: hasE1rm ? e1rmReps : null,
      actualOneRepMax: actual,
      volumeKg,
      workingSetCount: working.length,
      summary: formatPerformance(sets, unit),
    });
  }

  sessions.sort((a, b) => (isEarlierSession(a, b) ? -1 : isEarlierSession(b, a) ? 1 : 0));

  let bestWeight: WeightMark | null = null;
  let bestE1rm: E1rmMark | null = null;
  for (const session of sessions) {
    if (
      session.bestWeightKg > 0 &&
      (!bestWeight ||
        session.bestWeightKg > bestWeight.weightKg ||
        (session.bestWeightKg === bestWeight.weightKg && session.bestReps > bestWeight.reps))
    ) {
      bestWeight = { weightKg: session.bestWeightKg, reps: session.bestReps, date: session.date };
    }
    if (
      session.bestE1rmKg != null &&
      session.e1rmWeightKg != null &&
      session.e1rmReps != null &&
      (!bestE1rm || session.bestE1rmKg > bestE1rm.e1rmKg)
    ) {
      bestE1rm = {
        e1rmKg: session.bestE1rmKg,
        weightKg: session.e1rmWeightKg,
        reps: session.e1rmReps,
        date: session.date,
        actual: session.actualOneRepMax,
      };
    }
  }

  return { sessions, bestWeight, bestE1rm };
}

export function latestExerciseId(log: TrainingLog): string | null {
  return recentLoggedExercises(log, 1)[0]?.id ?? null;
}

/** Most recently used exercises, newest workout first. Archived exercises are skipped. */
export function recentLoggedExercises(log: TrainingLog, limit = 6): Exercise[] {
  const exerciseById = new Map(log.exercises.map((exercise) => [exercise.id, exercise]));
  const entriesByWorkout = groupBy(log.entries, (entry) => entry.workoutId);
  const completed = log.workouts.filter((workout) => workout.status === 'completed').slice().sort(compareSessionsDesc);
  const picked: Exercise[] = [];
  const seen = new Set<string>();
  for (const workout of completed) {
    const entries = (entriesByWorkout.get(workout.id) ?? []).slice().sort((a, b) => a.order - b.order);
    for (const entry of entries) {
      if (seen.has(entry.exerciseId)) continue;
      const exercise = exerciseById.get(entry.exerciseId);
      if (!exercise || exercise.archived) continue;
      seen.add(entry.exerciseId);
      picked.push(exercise);
      if (picked.length >= limit) return picked;
    }
  }
  return picked;
}

export function weeklyBuckets(summaries: WorkoutSummary[], start: string, end: string): TimeBucket[] {
  return enumerateWeeks(start, end).map((week) => {
    const next = addDays(week, 7);
    const inWeek = summaries.filter(
      (item) => item.status === 'completed' && item.date >= week && item.date < next && item.date >= start && item.date <= end,
    );
    return bucketFrom(week, inWeek);
  });
}

export function monthlyBuckets(summaries: WorkoutSummary[], start: string, end: string): TimeBucket[] {
  return enumerateMonths(start, end).map((month) => {
    const key = month.slice(0, 7);
    const inMonth = summaries.filter(
      (item) => item.status === 'completed' && item.date >= start && item.date <= end && item.date.slice(0, 7) === key,
    );
    return bucketFrom(month, inMonth);
  });
}

export function volumeByMuscle(log: TrainingLog, start: string, end: string): MuscleVolume[] {
  const workoutById = new Map(log.workouts.map((workout) => [workout.id, workout]));
  const exerciseById = new Map(log.exercises.map((exercise) => [exercise.id, exercise]));
  const setsByEntry = groupBy(log.sets, (set) => set.workoutExerciseId);
  const totals = new Map<MuscleGroup, { sets: number; volumeKg: number }>();

  for (const entry of log.entries) {
    const workout = workoutById.get(entry.workoutId);
    if (!workout || workout.status !== 'completed' || workout.date < start || workout.date > end) continue;
    const muscle = exerciseById.get(entry.exerciseId)?.muscleGroup ?? 'other';
    const current = totals.get(muscle) ?? { sets: 0, volumeKg: 0 };
    for (const set of setsByEntry.get(entry.id) ?? []) {
      if (!isWorkingSet(set.setType)) continue;
      current.sets += 1;
      current.volumeKg += setVolumeKg(set);
    }
    totals.set(muscle, current);
  }

  return [...totals.entries()]
    .map(([muscleGroup, totalsForGroup]) => ({
      muscleGroup,
      label: muscleLabel(muscleGroup),
      sets: totalsForGroup.sets,
      volumeKg: totalsForGroup.volumeKg,
    }))
    .filter((item) => item.sets > 0)
    .sort((a, b) => b.sets - a.sets || a.label.localeCompare(b.label));
}

/** One point per calendar day. If several entries share a date, the latest edit is kept. */
export function bodyWeightSeries(entries: BodyWeightEntry[]): BodyWeightPoint[] {
  const byDate = new Map<string, BodyWeightEntry>();
  for (const entry of entries) {
    const existing = byDate.get(entry.date);
    if (!existing || existing.updatedAt < entry.updatedAt) byDate.set(entry.date, entry);
  }
  return [...byDate.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((entry) => ({ id: entry.id, date: entry.date, weight: entry.weight, unit: entry.unit }));
}

export function workoutDisplayName(summary: Pick<WorkoutSummary, 'title' | 'exerciseNames'>): string {
  if (summary.title.trim()) return summary.title.trim();
  if (summary.exerciseNames.length > 0) return summary.exerciseNames.join(', ');
  return 'Workout';
}

function bucketFrom(start: string, items: WorkoutSummary[]): TimeBucket {
  return {
    start,
    volumeKg: items.reduce((sum, item) => sum + item.volumeKg, 0),
    workouts: items.length,
  };
}

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const id = key(item);
    const list = map.get(id);
    if (list) list.push(item);
    else map.set(id, [item]);
  }
  return map;
}
