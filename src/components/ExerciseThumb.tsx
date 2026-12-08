import { exerciseImageSrc } from '../lib/exerciseImages.ts';
import { muscleLabel } from '../lib/labels.ts';
import type { MuscleGroup } from '../types/models.ts';

export function ExerciseThumb({
  exercise,
  size = 56,
}: {
  exercise: { id: string; name: string; muscleGroup: MuscleGroup };
  size?: number;
}) {
  return (
    <img
      src={exerciseImageSrc(exercise)}
      alt=""
      width={size}
      height={size}
      className="shrink-0 rounded-xl bg-canvas object-cover"
      style={{ width: size, height: size }}
    />
  );
}

export function ExerciseRow({
  exercise,
  onSelect,
  trailing,
}: {
  exercise: { id: string; name: string; muscleGroup: MuscleGroup; equipment: string; archived?: boolean; isCustom?: boolean };
  onSelect: () => void;
  trailing?: string;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className="flex min-h-16 w-full items-center gap-3 border-b border-line px-3 py-2.5 text-left last:border-b-0 active:bg-canvas"
    >
      <ExerciseThumb exercise={exercise} />
      <span className="min-w-0">
        <span className="block truncate font-medium">{exercise.name}</span>
        <span className="block truncate text-sm text-muted">
          {muscleLabel(exercise.muscleGroup)}
          {exercise.equipment ? ` · ${exercise.equipment}` : ''}
          {trailing ? ` · ${trailing}` : ''}
        </span>
      </span>
    </button>
  );
}
