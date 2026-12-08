import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { DatePrompt } from '../components/DatePrompt.tsx';
import { Button, ConfirmDialog, EmptyState, inputClass, Segmented } from '../components/ui.tsx';
import { WorkoutCard } from '../components/WorkoutCard.tsx';
import { useTraining, useToast } from '../context/appState.tsx';
import { deleteWorkout } from '../db/repository.ts';
import { useCreateWorkout } from '../hooks/useCreateWorkout.ts';
import { todayDateString } from '../lib/dates.ts';
import { errorMessage } from '../lib/errors.ts';
import { formatWeekdayDate } from '../lib/format.ts';
import { summarizeWorkouts, type WorkoutSummary } from '../lib/metrics.ts';

type Filter = 'all' | 'completed' | 'draft';

export function WorkoutsPage() {
  const { log, settings } = useTraining();
  const navigate = useNavigate();
  const toast = useToast();
  const { create, creating } = useCreateWorkout();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [pastOpen, setPastOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<WorkoutSummary | null>(null);
  const today = todayDateString();
  const summaries = useMemo(() => summarizeWorkouts(log), [log]);

  const filtered = summaries.filter((workout) => {
    if (filter === 'completed' && workout.status !== 'completed') return false;
    if (filter === 'draft' && workout.status !== 'draft') return false;
    const needle = query.trim().toLowerCase();
    if (!needle) return true;
    return (
      workout.title.toLowerCase().includes(needle) ||
      workout.notes.toLowerCase().includes(needle) ||
      workout.exerciseNames.some((name) => name.toLowerCase().includes(needle))
    );
  });

  const groups: { date: string; items: WorkoutSummary[] }[] = [];
  for (const workout of filtered) {
    const last = groups[groups.length - 1];
    if (last?.date === workout.date) last.items.push(workout);
    else groups.push({ date: workout.date, items: [workout] });
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    try {
      await deleteWorkout(pendingDelete.id);
      toast('Workout deleted');
    } catch (error) {
      toast(errorMessage(error, 'Could not delete that workout.'));
    } finally {
      setPendingDelete(null);
    }
  }

  return (
    <div className="space-y-4 pb-4">
      <div className="flex gap-2">
        <Button className="flex-1" disabled={creating} onClick={() => void create(today)}>
          Start today
        </Button>
        <Button variant="secondary" className="flex-1" disabled={creating} onClick={() => setPastOpen(true)}>
          Log past
        </Button>
      </div>
      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search title or exercise"
        aria-label="Search workouts"
        className={inputClass}
      />
      <Segmented
        label="Workout filter"
        value={filter}
        onChange={setFilter}
        options={[
          { id: 'all', label: 'All' },
          { id: 'completed', label: 'Completed' },
          { id: 'draft', label: 'Drafts' },
        ]}
      />

      {summaries.length === 0 ? (
        <EmptyState title="No history yet" message="Workouts are listed by the day you trained, even when you enter them later." />
      ) : filtered.length === 0 ? (
        <EmptyState title="Nothing matches" message="Try another exercise name, title, or filter." />
      ) : (
        groups.map((group) => (
          <section key={group.date} className="space-y-2">
            <h2 className="px-1 text-sm font-medium text-muted">{formatWeekdayDate(group.date)}</h2>
            {group.items.map((workout) => (
              <div key={workout.id} className="flex items-stretch gap-2">
                <div className="min-w-0 flex-1">
                  <WorkoutCard
                    summary={workout}
                    unit={settings.weightUnit}
                    today={today}
                    onOpen={() => navigate(`/workout/${workout.id}`)}
                  />
                </div>
                <button
                  type="button"
                  aria-label={`Delete ${workout.title || 'workout'}`}
                  onClick={() => setPendingDelete(workout)}
                  className="rounded-2xl border border-line px-3 text-sm font-medium text-danger"
                >
                  Delete
                </button>
              </div>
            ))}
          </section>
        ))
      )}

      <DatePrompt
        open={pastOpen}
        title="Log a past workout"
        message="Pick the day you trained. Several workouts can share the same date."
        confirmLabel="Create workout"
        onClose={() => setPastOpen(false)}
        onConfirm={(date) => {
          setPastOpen(false);
          void create(date);
        }}
      />
      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete workout?"
        message="This removes the workout and its sets from this device. A Google Drive backup is not changed until the next backup."
        confirmLabel="Delete"
        danger
        onClose={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
