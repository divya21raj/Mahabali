import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { DatePrompt } from '../components/DatePrompt.tsx';
import { EmptyState, Button } from '../components/ui.tsx';
import { WorkoutCard } from '../components/WorkoutCard.tsx';
import { useTraining } from '../context/appState.tsx';
import { useCreateWorkout } from '../hooks/useCreateWorkout.ts';
import { addDays, todayDateString, startOfWeek } from '../lib/dates.ts';
import { formatRelativeDay } from '../lib/format.ts';
import { enumerateWeeks } from '../lib/dates.ts';
import { summarizeWorkouts } from '../lib/metrics.ts';
import { formatVolume } from '../lib/units.ts';

export function DashboardPage() {
  const { log, settings } = useTraining();
  const navigate = useNavigate();
  const { create, creating } = useCreateWorkout();
  const [pastOpen, setPastOpen] = useState(false);
  const today = todayDateString();
  const summaries = useMemo(() => summarizeWorkouts(log), [log]);
  const completed = summaries.filter((item) => item.status === 'completed');
  const drafts = summaries.filter((item) => item.status === 'draft');
  const monthKey = today.slice(0, 7);
  const monthCount = completed.filter((item) => item.date.slice(0, 7) === monthKey).length;
  const weekStart = startOfWeek(today);
  const weekEnd = addDays(weekStart, 6);
  const weekCount = completed.filter((item) => item.date >= weekStart && item.date <= weekEnd).length;
  const last = completed[0];
  const recentStart = addDays(today, -6);
  const recentVolume = completed
    .filter((item) => item.date >= recentStart && item.date <= today)
    .reduce((sum, item) => sum + item.volumeKg, 0);
  const spark = enumerateWeeks(addDays(today, -49), today)
    .slice(-8)
    .map((week) =>
      completed
        .filter((item) => item.date >= week && item.date < addDays(week, 7))
        .reduce((sum, item) => sum + item.volumeKg, 0),
    );
  const sparkMax = Math.max(...spark, 1);
  const backupAttention =
    settings.autoBackup && settings.lastBackupStatus && settings.lastBackupStatus !== 'success'
      ? (settings.lastBackupError ?? 'Open settings to reconnect Google Drive.')
      : null;

  return (
    <div className="space-y-5 pb-2">
      {backupAttention ? (
        <Link to="/settings" className="block rounded-2xl border border-line bg-surface px-4 py-3">
          <span className="block text-sm font-semibold">Backup needs attention</span>
          <span className="mt-1 block text-sm leading-relaxed text-muted">{backupAttention}</span>
        </Link>
      ) : null}

      <div className="grid grid-cols-2 gap-3">
        <Stat label="This month" value={String(monthCount)} hint="workouts" />
        <Stat label="This week" value={String(weekCount)} hint="workouts" />
        <div className="col-span-2">
          <Stat
            label="Last workout"
            value={last ? formatRelativeDay(last.date, today) : '—'}
            hint={last ? last.title || 'Completed' : 'None yet'}
          />
        </div>
      </div>

      <div className="space-y-2">
        <Button className="w-full" disabled={creating} onClick={() => void create(today)}>
          Start workout
        </Button>
        <Button variant="secondary" className="w-full" disabled={creating} onClick={() => setPastOpen(true)}>
          Log a past workout
        </Button>
      </div>

      {drafts.length > 0 ? (
        <section className="space-y-2">
          <h2 className="text-sm font-medium text-muted">Drafts</h2>
          {drafts.slice(0, 3).map((draft) => (
            <WorkoutCard
              key={draft.id}
              summary={draft}
              unit={settings.weightUnit}
              today={today}
              showDate
              onOpen={() => navigate(`/workout/${draft.id}`)}
            />
          ))}
        </section>
      ) : null}

      <section className="space-y-2">
        <h2 className="text-sm font-medium text-muted">Recent</h2>
        {completed.length === 0 ? (
          <EmptyState
            title="No workouts yet"
            message="Start today’s session, or log one from any past date. The workout date is the day you trained."
          />
        ) : (
          completed.slice(0, 5).map((workout) => (
            <WorkoutCard
              key={workout.id}
              summary={workout}
              unit={settings.weightUnit}
              today={today}
              showDate
              onOpen={() => navigate(`/workout/${workout.id}`)}
            />
          ))
        )}
      </section>

      <section className="rounded-2xl border border-line bg-surface p-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-sm font-medium text-muted">Volume · last 7 days</h2>
          <p className="text-lg font-semibold tabular-nums">{formatVolume(recentVolume, settings.weightUnit)}</p>
        </div>
        <div className="mt-3 flex h-16 items-end gap-1.5" aria-hidden="true">
          {spark.map((value, index) => (
            <div
              key={index}
              className={`flex-1 rounded-sm ${value > 0 ? 'bg-accent' : 'bg-line'}`}
              style={{ height: `${Math.max(value > 0 ? 12 : 6, (value / sparkMax) * 100)}%` }}
            />
          ))}
        </div>
        <p className="mt-2 text-xs leading-relaxed text-muted">Working sets only. Warm-ups are not included.</p>
      </section>

      <DatePrompt
        open={pastOpen}
        title="Log a past workout"
        message="Pick the day you trained. It can be any date, including days that already have a workout."
        confirmLabel="Create workout"
        onClose={() => setPastOpen(false)}
        onConfirm={(date) => {
          setPastOpen(false);
          void create(date);
        }}
      />
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface px-4 py-3">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className="mt-1 truncate text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
      <p className="truncate text-xs text-muted">{hint}</p>
    </div>
  );
}
