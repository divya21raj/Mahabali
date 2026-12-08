import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { BarChart, LineChart } from '../components/Charts.tsx';
import { ExercisePicker } from '../components/ExercisePicker.tsx';
import { ExerciseThumb } from '../components/ExerciseThumb.tsx';
import { Button, Card, ConfirmDialog, EmptyState, Field, inputClass, Segmented } from '../components/ui.tsx';
import { useToast, useTraining } from '../context/appState.tsx';
import { deleteBodyWeight, upsertBodyWeight } from '../db/repository.ts';
import { isValidDateString, rangeBounds, todayDateString, type TimeRange } from '../lib/dates.ts';
import { errorMessage } from '../lib/errors.ts';
import { formatMonthLabel, formatShortDate } from '../lib/format.ts';
import {
  bodyWeightSeries,
  buildExerciseProgress,
  EPLEY_DESCRIPTION,
  latestExerciseId,
  monthlyBuckets,
  recentLoggedExercises,
  summarizeWorkouts,
  volumeByMuscle,
  weeklyBuckets,
} from '../lib/metrics.ts';
import { formatVolume, fromKilograms, roundWeight, weightForInput } from '../lib/units.ts';
import { parseWeight } from '../lib/workoutForm.ts';
import type { Exercise, WeightUnit } from '../types/models.ts';

type Panel = 'exercise' | 'volume' | 'body';

const ranges: { id: TimeRange; label: string }[] = [
  { id: '1M', label: '1M' },
  { id: '3M', label: '3M' },
  { id: '1Y', label: '1Y' },
  { id: 'all', label: 'All' },
];

export function ProgressPage() {
  const { log, settings } = useTraining();
  const [panel, setPanel] = useState<Panel>('exercise');
  const [range, setRange] = useState<TimeRange>('3M');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const unit = settings.weightUnit;
  const today = todayDateString();
  const summaries = useMemo(() => summarizeWorkouts(log), [log]);
  const completed = summaries.filter((item) => item.status === 'completed');
  const exerciseId = selectedId ?? latestExerciseId(log);
  const exercise = log.exercises.find((item) => item.id === exerciseId) ?? null;
  const progress = useMemo(
    () => (exerciseId ? buildExerciseProgress(log, exerciseId, unit) : null),
    [exerciseId, log, unit],
  );
  const dates = completed.map((item) => item.date);
  const earliest = dates.length > 0 ? dates.reduce((min, date) => (date < min ? date : min)) : today;
  const latest = dates.length > 0 ? dates.reduce((max, date) => (date > max ? date : max)) : today;
  const bounds = rangeBounds(range, today, earliest, latest);

  return (
    <div className="space-y-4 pb-6">
      <Segmented
        label="Progress section"
        value={panel}
        onChange={setPanel}
        options={[
          { id: 'exercise', label: 'Exercise' },
          { id: 'volume', label: 'Volume' },
          { id: 'body', label: 'Body weight' },
        ]}
      />
      {panel !== 'body' ? <Segmented label="Time range" value={range} onChange={setRange} options={ranges} /> : null}
      {panel === 'exercise' ? (
        <ExercisePanel
          exercise={exercise}
          progress={progress}
          start={bounds.start}
          end={bounds.end}
          unit={unit}
          onPick={() => setPickerOpen(true)}
        />
      ) : null}
      {panel === 'volume' ? <VolumePanel summaries={summaries} log={log} start={bounds.start} end={bounds.end} unit={unit} /> : null}
      {panel === 'body' ? <BodyPanel /> : null}
      <ExercisePicker
        open={pickerOpen}
        exercises={log.exercises}
        recent={recentLoggedExercises(log)}
        includeArchived
        onClose={() => setPickerOpen(false)}
        onSelect={(item) => {
          setSelectedId(item.id);
          setPickerOpen(false);
        }}
      />
    </div>
  );
}

function ExercisePanel({
  exercise,
  progress,
  start,
  end,
  unit,
  onPick,
}: {
  exercise: Exercise | null;
  progress: ReturnType<typeof buildExerciseProgress> | null;
  start: string;
  end: string;
  unit: WeightUnit;
  onPick: () => void;
}) {
  const navigate = useNavigate();
  const [chart, setChart] = useState<'weight' | 'e1rm'>('weight');
  if (!exercise || !progress) {
    return <EmptyState title="No exercise yet" message="Complete a workout to see how a lift changes over time." />;
  }
  const sessions = progress.sessions.filter((session) => session.date >= start && session.date <= end);
  const weightPoints = sessions
    .filter((session) => session.bestWeightKg > 0)
    .map((session) => ({ label: formatShortDate(session.date), value: displayNumber(session.bestWeightKg, unit) }));
  const e1rmPoints = sessions
    .filter((session) => session.bestE1rmKg != null)
    .map((session) => ({ label: formatShortDate(session.date), value: displayNumber(session.bestE1rmKg ?? 0, unit) }));
  const points = chart === 'weight' ? weightPoints : e1rmPoints;

  return (
    <div className="space-y-4">
      <button type="button" onClick={onPick} className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface px-3 py-3 text-left">
        <ExerciseThumb exercise={exercise} />
        <span className="min-w-0">
          <span className="block text-xs font-medium text-muted">Exercise</span>
          <span className="mt-0.5 block truncate text-lg font-semibold">{exercise.name}</span>
        </span>
      </button>
      <div className="grid grid-cols-2 gap-3">
        <Card>
          <p className="text-xs font-medium text-muted">Best weight</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">
            {progress.bestWeight ? `${displayKg(progress.bestWeight.weightKg, unit)} × ${progress.bestWeight.reps}` : '—'}
          </p>
          {progress.bestWeight ? <p className="text-xs text-muted">{formatShortDate(progress.bestWeight.date)}</p> : null}
        </Card>
        <Card>
          <p className="text-xs font-medium text-muted">{progress.bestE1rm?.actual ? 'Best single' : 'Best est. 1RM'}</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">
            {progress.bestE1rm ? displayKg(progress.bestE1rm.e1rmKg, unit) : '—'}
          </p>
          {progress.bestE1rm ? (
            <p className="text-xs text-muted">
              {progress.bestE1rm.actual ? 'Actual lift' : 'Epley estimate'} · {formatShortDate(progress.bestE1rm.date)}
            </p>
          ) : null}
        </Card>
      </div>
      <Segmented
        label="Chart"
        value={chart}
        onChange={setChart}
        options={[
          { id: 'weight', label: 'Working weight' },
          { id: 'e1rm', label: 'Est. 1RM' },
        ]}
      />
      <Card>
        {points.length === 0 ? (
          <p className="text-sm text-muted">No working sets in this range.</p>
        ) : (
          <LineChart
            points={points}
            formatValue={(value) => String(roundWeight(value))}
            ariaLabel={`${exercise.name} ${chart === 'weight' ? 'working weight' : 'estimated one rep max'}`}
          />
        )}
        <p className="mt-3 text-xs leading-relaxed text-muted">{EPLEY_DESCRIPTION}</p>
      </Card>
      <div className="space-y-2">
        {[...sessions].reverse().map((session) => (
          <button
            key={session.workoutId + session.date}
            type="button"
            onClick={() => navigate(`/workout/${session.workoutId}`)}
            className="w-full rounded-2xl border border-line bg-surface px-4 py-3 text-left"
          >
            <span className="flex items-baseline justify-between gap-3">
              <span className="font-medium">{formatShortDate(session.date)}</span>
              <span className="text-sm tabular-nums text-muted">{formatVolume(session.volumeKg, unit)}</span>
            </span>
            <span className="mt-1 block text-sm text-muted">{session.summary}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function VolumePanel({
  summaries,
  log,
  start,
  end,
  unit,
}: {
  summaries: ReturnType<typeof summarizeWorkouts>;
  log: ReturnType<typeof useTraining>['log'];
  start: string;
  end: string;
  unit: WeightUnit;
}) {
  const weeks = weeklyBuckets(summaries, start, end);
  const months = monthlyBuckets(summaries, start, end);
  const visibleWeeks = weeks.length > 16 ? weeks.slice(-16) : weeks;
  const visibleMonths = months.length > 24 ? months.filter((month) => month.volumeKg > 0 || month.workouts > 0) : months;
  const muscles = volumeByMuscle(log, start, end);
  const maxSets = Math.max(...muscles.map((item) => item.sets), 1);
  const completed = summaries.filter((item) => item.status === 'completed' && item.date >= start && item.date <= end);
  if (completed.length === 0) {
    return <EmptyState title="No training in this range" message="Completed workouts will show volume, frequency, and sets by muscle group." />;
  }
  return (
    <div className="space-y-4">
      <Card>
        <h2 className="text-sm font-medium text-muted">Weekly volume</h2>
        <div className="mt-3">
          <BarChart
            points={visibleWeeks.map((week) => ({ label: formatShortDate(week.start), value: roundWeight(fromKilograms(week.volumeKg, unit), 0) }))}
            formatValue={(value) => `${Math.round(value)} ${unit}`}
            ariaLabel="Weekly training volume"
          />
        </div>
        {weeks.length > visibleWeeks.length ? (
          <p className="mt-2 text-xs text-muted">Showing the latest 16 weeks in this range. Monthly volume covers the rest.</p>
        ) : null}
      </Card>
      <Card>
        <h2 className="text-sm font-medium text-muted">Monthly volume</h2>
        <div className="mt-3">
          <BarChart
            points={visibleMonths.map((month) => ({
              label: formatMonthLabel(month.start),
              value: roundWeight(fromKilograms(month.volumeKg, unit), 0),
            }))}
            formatValue={(value) => `${Math.round(value)} ${unit}`}
            ariaLabel="Monthly training volume"
          />
        </div>
        {months.length > visibleMonths.length ? (
          <p className="mt-2 text-xs text-muted">Showing months that include a workout.</p>
        ) : null}
      </Card>
      <Card>
        <h2 className="text-sm font-medium text-muted">Workout frequency</h2>
        <div className="mt-3">
          <BarChart
            points={visibleWeeks.map((week) => ({ label: formatShortDate(week.start), value: week.workouts }))}
            formatValue={(value) => String(value)}
            ariaLabel="Workouts per week"
          />
        </div>
      </Card>
      <Card>
        <h2 className="text-sm font-medium text-muted">Sets by muscle group</h2>
        <div className="mt-3 space-y-3">
          {muscles.map((muscle) => (
            <div key={muscle.muscleGroup}>
              <div className="mb-1 flex items-baseline justify-between text-sm">
                <span>{muscle.label}</span>
                <span className="tabular-nums text-muted">
                  {muscle.sets} sets · {formatVolume(muscle.volumeKg, unit)}
                </span>
              </div>
              <div className="h-2 rounded-full bg-line">
                <div className="h-2 rounded-full bg-accent" style={{ width: `${(muscle.sets / maxSets) * 100}%` }} />
              </div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs leading-relaxed text-muted">Warm-up sets are excluded. Drop sets are included.</p>
      </Card>
    </div>
  );
}

function BodyPanel() {
  const { log, settings } = useTraining();
  const toast = useToast();
  const today = todayDateString();
  const [date, setDate] = useState(today);
  const [weight, setWeight] = useState('');
  const [pendingId, setPendingId] = useState<string | null>(null);
  const points = bodyWeightSeries(log.bodyWeights);
  const chartPoints = points.map((point) => ({
    label: formatShortDate(point.date),
    value: Number(weightForInput(point.weight, point.unit, settings.weightUnit)),
  }));

  async function save() {
    const parsed = parseWeight(weight);
    if (!isValidDateString(date) || parsed == null || parsed <= 0) {
      toast('Enter a date and a body weight.');
      return;
    }
    try {
      await upsertBodyWeight(date, parsed, settings.weightUnit);
      setWeight('');
      toast('Body weight saved');
    } catch (error) {
      toast(errorMessage(error, 'Could not save body weight.'));
    }
  }

  async function confirmDelete() {
    if (!pendingId) return;
    await deleteBodyWeight(pendingId);
    setPendingId(null);
    toast('Body weight deleted');
  }

  return (
    <div className="space-y-4">
      <Card>
        <div className="space-y-3">
          <Field label="Date" hint="Any past date is allowed.">
            <input type="date" value={date} onChange={(event) => setDate(event.target.value)} className={inputClass} />
          </Field>
          <Field label={`Weight (${settings.weightUnit})`}>
            <input
              inputMode="decimal"
              value={weight}
              onChange={(event) => setWeight(event.target.value)}
              className={`${inputClass} tabular-nums`}
            />
          </Field>
          <Button className="w-full" onClick={() => void save()}>
            Save body weight
          </Button>
        </div>
      </Card>
      {points.length === 0 ? (
        <EmptyState title="No body weight yet" message="Log today’s weight, or add an older entry with the date picker." />
      ) : (
        <>
          <Card>
            <LineChart
              points={chartPoints}
              formatValue={(value) => String(roundWeight(value))}
              ariaLabel="Body weight over time"
            />
          </Card>
          <div className="space-y-2">
            {[...points].reverse().map((point) => (
              <div key={point.id} className="flex items-center justify-between rounded-2xl border border-line bg-surface px-4 py-3">
                <div>
                  <p className="font-medium">{formatShortDate(point.date)}</p>
                  <p className="text-sm tabular-nums text-muted">{weightForInput(point.weight, point.unit, settings.weightUnit)} {settings.weightUnit}</p>
                </div>
                <button type="button" onClick={() => setPendingId(point.id)} className="text-sm font-medium text-danger">
                  Delete
                </button>
              </div>
            ))}
          </div>
        </>
      )}
      <ConfirmDialog
        open={pendingId !== null}
        title="Delete body weight?"
        message="This removes the entry from this device."
        confirmLabel="Delete"
        danger
        onClose={() => setPendingId(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}

function displayNumber(kilograms: number, unit: WeightUnit): number {
  return roundWeight(fromKilograms(kilograms, unit));
}

function displayKg(kilograms: number, unit: WeightUnit): string {
  const value = displayNumber(kilograms, unit);
  const text = Number.isInteger(value) ? value.toFixed(0) : value.toFixed(1);
  return `${text} ${unit}`;
}
