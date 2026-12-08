import type { WorkoutSet, WeightUnit } from '../types/models.ts';
import { durationMinutes, parseLocalDate } from './dates.ts';
import { weightForInput } from './units.ts';

export function formatShortDate(value: string): string {
  return parseLocalDate(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatLongDate(value: string): string {
  return parseLocalDate(value).toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatWeekdayDate(value: string): string {
  return parseLocalDate(value).toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
}

export function formatMonthLabel(value: string): string {
  return parseLocalDate(value).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
}

export function formatRelativeDay(value: string, today: string): string {
  if (value === today) return 'Today';
  const yesterday = parseLocalDate(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayKey = [
    yesterday.getFullYear(),
    String(yesterday.getMonth() + 1).padStart(2, '0'),
    String(yesterday.getDate()).padStart(2, '0'),
  ].join('-');
  if (value === yesterdayKey) return 'Yesterday';
  return formatShortDate(value);
}

export function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatDuration(minutes: number | null): string | null {
  if (minutes == null) return null;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (hours === 0) return `${remainder}m`;
  if (remainder === 0) return `${hours}h`;
  return `${hours}h ${remainder}m`;
}

export function formatDurationFromTimes(start: string, end: string): string | null {
  return formatDuration(durationMinutes(start, end));
}

type SummarySet = Pick<WorkoutSet, 'weight' | 'unit' | 'reps' | 'setType'>;

/** "60 kg × 8, 8, 7" — warm-ups are omitted when the session also has working sets. */
export function formatPerformance(sets: SummarySet[], unit: WeightUnit): string {
  const working = sets.filter((set) => set.setType !== 'warmup');
  const source = working.length > 0 ? working : sets;
  if (source.length === 0) return 'No sets';
  const groups: { weight: string; reps: number[] }[] = [];
  for (const set of source) {
    const weight = weightForInput(set.weight, set.unit, unit);
    const last = groups[groups.length - 1];
    if (last && last.weight === weight) last.reps.push(set.reps);
    else groups.push({ weight, reps: [set.reps] });
  }
  const text = groups.map((group) => `${group.weight} ${unit} × ${group.reps.join(', ')}`).join(' · ');
  return working.length === 0 ? `Warm-up ${text}` : text;
}

export function formatPrevious(date: string, sets: SummarySet[], unit: WeightUnit): string {
  return `Previous · ${formatShortDate(date)} · ${formatPerformance(sets, unit)}`;
}
