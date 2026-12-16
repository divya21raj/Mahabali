import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { openDatabase } from '../db/db.ts';
import { ensureBuiltinExercises, ensureSettings, loadBackupData, recoverEditorSnapshots } from '../db/repository.ts';
import { errorMessage } from '../lib/errors.ts';
import { runWeeklyBackupIfDue } from '../services/sync.ts';
import type { TrainingLog } from '../lib/metrics.ts';
import type { Settings, ThemePreference } from '../types/models.ts';

interface TrainingContextValue {
  log: TrainingLog;
  settings: Settings;
}

const TrainingContext = createContext<TrainingContextValue | null>(null);

export function TrainingProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        await openDatabase();
        await ensureBuiltinExercises();
        await ensureSettings();
        await recoverEditorSnapshots();
        if (!cancelled) setReady(true);
      } catch (err) {
        if (!cancelled) setError(errorMessage(err, 'Could not open your workout data.'));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const log = useLiveQuery(async () => {
    if (!ready) return undefined;
    const data = await loadBackupData();
    return {
      workouts: data.workouts,
      entries: data.workoutExercises,
      sets: data.sets,
      exercises: data.exercises,
      bodyWeights: data.bodyWeights,
    } satisfies TrainingLog;
  }, [ready]);

  const settings = useLiveQuery(() => (ready ? ensureSettings() : undefined), [ready]);
  useTheme(settings?.theme ?? 'system');

  useEffect(() => {
    if (!ready) return;
    void runWeeklyBackupIfDue();
  }, [ready]);

  if (error) {
    return (
      <div className="mx-auto flex h-dvh max-w-md flex-col justify-center bg-canvas px-6">
        <h1 className="text-2xl font-semibold">Storage unavailable</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">{error}</p>
      </div>
    );
  }

  if (!ready || !log || !settings) {
    return (
      <div className="flex h-dvh items-center justify-center bg-canvas">
        <p className="text-lg font-semibold tracking-tight">Mahabali</p>
      </div>
    );
  }

  return <TrainingContext.Provider value={{ log, settings }}>{children}</TrainingContext.Provider>;
}

export function useTraining(): TrainingContextValue {
  const value = useContext(TrainingContext);
  if (!value) throw new Error('Training data is not ready.');
  return value;
}

function useTheme(theme: ThemePreference) {
  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && media.matches);
      root.classList.toggle('dark', dark);
      root.style.colorScheme = dark ? 'dark' : 'light';
      localStorage.setItem('mahabali-theme', theme);
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#09090b' : '#f4f4f5');
      document
        .querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')
        ?.setAttribute('content', dark ? 'black' : 'default');
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);
}

const ToastContext = createContext<(message: string) => void>(() => undefined);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<{ id: string; message: string }[]>([]);
  const push = useCallback((message: string) => {
    const id = crypto.randomUUID();
    setToasts((current) => [...current.slice(-2), { id, message }]);
    window.setTimeout(() => {
      setToasts((current) => current.filter((item) => item.id !== id));
    }, 3600);
  }, []);

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-[80] flex flex-col items-center gap-2 px-4">
        {toasts.map((toast) => (
          <div key={toast.id} className="max-w-sm rounded-2xl bg-ink px-4 py-3 text-center text-sm font-medium text-canvas shadow-lg">
            {toast.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): (message: string) => void {
  return useContext(ToastContext);
}
