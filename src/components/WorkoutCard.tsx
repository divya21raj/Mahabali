import { formatDuration, formatRelativeDay } from '../lib/format.ts';
import { workoutDisplayName, type WorkoutSummary } from '../lib/metrics.ts';
import { formatVolume } from '../lib/units.ts';
import type { WeightUnit } from '../types/models.ts';

export function WorkoutCard({
  summary,
  unit,
  today,
  showDate = false,
  onOpen,
}: {
  summary: WorkoutSummary;
  unit: WeightUnit;
  today: string;
  showDate?: boolean;
  onOpen: () => void;
}) {
  const duration = formatDuration(summary.durationMinutes);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="w-full rounded-2xl border border-line bg-surface px-4 py-3 text-left active:bg-canvas"
    >
      <span className="flex items-start justify-between gap-3">
        <span className="min-w-0">
          <span className="block truncate font-semibold">{workoutDisplayName(summary)}</span>
          <span className="mt-0.5 block truncate text-sm text-muted">
            {summary.exerciseNames.length > 0 ? summary.exerciseNames.join(', ') : 'No exercises yet'}
          </span>
        </span>
        {summary.status === 'draft' ? (
          <span className="shrink-0 rounded-full bg-line px-2 py-0.5 text-xs font-medium text-muted">Draft</span>
        ) : null}
      </span>
      <span className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
        {showDate ? <span>{formatRelativeDay(summary.date, today)}</span> : null}
        <span>
          {summary.totalSets} {summary.totalSets === 1 ? 'set' : 'sets'}
        </span>
        <span className="tabular-nums">{formatVolume(summary.volumeKg, unit)}</span>
        {duration ? <span>{duration}</span> : null}
      </span>
    </button>
  );
}
