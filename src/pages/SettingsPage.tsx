import { useEffect, useRef, useState } from 'react';
import { RestoreDialog } from '../components/RestoreDialog.tsx';
import { Button, Card, Segmented } from '../components/ui.tsx';
import { useToast, useTraining } from '../context/appState.tsx';
import {
  exportBackup,
  loadPreRestoreSnapshot,
  restoreBackup,
  updateSettings,
} from '../db/repository.ts';
import { APP_SCHEMA_VERSION, parseBackup, type BackupFile, type RestoreMode } from '../lib/backup.ts';
import { errorMessage } from '../lib/errors.ts';
import { formatTimestamp } from '../lib/format.ts';
import { disconnectGoogle, hasGoogleToken, isGoogleConfigured, requestGoogleToken } from '../lib/googleDrive.ts';
import { fetchDriveBackup, runManualBackup } from '../services/sync.ts';
import type { ThemePreference, WeightUnit } from '../types/models.ts';

export function SettingsPage() {
  const { log, settings } = useTraining();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<BackupFile | null>(null);
  const [snapshot, setSnapshot] = useState<BackupFile | null>(null);

  useEffect(() => {
    void loadPreRestoreSnapshot().then(setSnapshot);
  }, [settings.updatedAt]);

  async function connect() {
    setBusy(true);
    try {
      await requestGoogleToken(true);
      await updateSettings({ googleConnected: true, lastBackupError: null });
      toast('Google Drive connected');
    } catch (error) {
      toast(errorMessage(error, 'Could not connect Google Drive.'));
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    setBusy(true);
    try {
      await disconnectGoogle();
      await updateSettings({ googleConnected: false });
      toast('Google Drive disconnected');
    } catch (error) {
      toast(errorMessage(error, 'Could not disconnect Google Drive.'));
    } finally {
      setBusy(false);
    }
  }

  async function backupNow() {
    setBusy(true);
    try {
      await runManualBackup();
      toast('Backup uploaded to Google Drive');
    } catch (error) {
      toast(errorMessage(error, 'Backup failed.'));
    } finally {
      setBusy(false);
    }
  }

  async function restoreFromDrive() {
    setBusy(true);
    try {
      setPending(await fetchDriveBackup());
    } catch (error) {
      toast(errorMessage(error, 'Could not download the backup.'));
    } finally {
      setBusy(false);
    }
  }

  async function downloadFile() {
    try {
      const file = await exportBackup();
      const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `mahabali-backup-${file.exportedAt.slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast(errorMessage(error, 'Could not export your data.'));
    }
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    try {
      setPending(parseBackup(JSON.parse(await file.text())));
    } catch (error) {
      toast(errorMessage(error, 'That file is not a valid Mahabali backup.'));
    }
  }

  async function confirmRestore(mode: RestoreMode) {
    if (!pending) return;
    setBusy(true);
    try {
      const plan = await restoreBackup(pending, mode);
      setSnapshot(await loadPreRestoreSnapshot());
      setPending(null);
      const summary =
        mode === 'replace'
          ? 'Local data was replaced. A snapshot of the previous data is kept on this device.'
          : `Merged ${plan.counts.added} new and ${plan.counts.updated} updated records. ${plan.counts.keptLocal} local records were kept.`;
      toast(summary);
      if (plan.warnings.length > 0) toast(plan.warnings[0] ?? 'The backup contained duplicate records.');
    } catch (error) {
      toast(errorMessage(error, 'Could not restore that backup.'));
    } finally {
      setBusy(false);
    }
  }

  const connected = settings.googleConnected;
  const signedIn = hasGoogleToken();

  return (
    <div className="space-y-4 pb-8">
      <Card>
        <h2 className="text-sm font-medium text-muted">Units</h2>
        <div className="mt-3">
          <Segmented
            label="Weight unit"
            value={settings.weightUnit}
            onChange={(weightUnit: WeightUnit) => void updateSettings({ weightUnit })}
            options={[
              { id: 'kg', label: 'Kilograms' },
              { id: 'lb', label: 'Pounds' },
            ]}
          />
        </div>
      </Card>
      <Card>
        <h2 className="text-sm font-medium text-muted">Appearance</h2>
        <div className="mt-3">
          <Segmented
            label="Theme"
            value={settings.theme}
            onChange={(theme: ThemePreference) => void updateSettings({ theme })}
            options={[
              { id: 'system', label: 'System' },
              { id: 'light', label: 'Light' },
              { id: 'dark', label: 'Dark' },
            ]}
          />
        </div>
      </Card>
      <Card>
        <h2 className="font-semibold">Google Drive</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Backups are private JSON files in the app’s hidden Drive folder. Mahabali keeps working when Drive is
          disconnected or you are offline. The OAuth client ID is public. A client secret is never stored in the app.
        </p>
        {!isGoogleConfigured() ? (
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Add <span className="font-medium text-ink">VITE_GOOGLE_CLIENT_ID</span> and rebuild to enable Drive. File
            export below works without it.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            <p className="text-sm">
              {connected ? (signedIn ? 'Connected for this session.' : 'Connected. Sign in again to back up.') : 'Not connected.'}
            </p>
            {settings.lastBackupAt ? (
              <p className="text-sm text-muted">Last successful backup {formatTimestamp(settings.lastBackupAt)}.</p>
            ) : (
              <p className="text-sm text-muted">No successful Drive backup yet.</p>
            )}
            {settings.lastBackupError ? <p className="text-sm text-danger">{settings.lastBackupError}</p> : null}
            <div>
              <p className="mb-2 text-sm font-medium text-muted">Automatic backup</p>
              <Segmented
                label="Automatic backup"
                value={settings.autoBackup ? 'on' : 'off'}
                onChange={(value) => void updateSettings({ autoBackup: value === 'on' })}
                options={[
                  { id: 'off', label: 'Off' },
                  { id: 'on', label: 'Weekly' },
                ]}
              />
            </div>
            <p className="text-xs leading-relaxed text-muted">
              Weekly backup runs when you open the app, if the last successful backup is at least 7 days old. The phone
              cannot upload while the app is closed. Use Back up now anytime. A failed backup does not change your
              workouts.
            </p>
            {connected ? (
              <>
                <Button className="w-full" disabled={busy} onClick={() => void (signedIn ? backupNow() : connect())}>
                  {signedIn ? 'Back up now' : 'Reconnect Google Drive'}
                </Button>
                <Button variant="secondary" className="w-full" disabled={busy} onClick={() => void restoreFromDrive()}>
                  Restore from Drive
                </Button>
                <Button variant="ghost" className="w-full" disabled={busy} onClick={() => void disconnect()}>
                  Disconnect
                </Button>
              </>
            ) : (
              <Button className="w-full" disabled={busy} onClick={() => void connect()}>
                Connect Google Drive
              </Button>
            )}
          </div>
        )}
      </Card>
      <Card>
        <h2 className="font-semibold">File backup</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          A JSON file contains every workout, exercise, body weight entry, and your settings. Importing never overwrites
          local data until you choose merge or replace.
        </p>
        <div className="mt-4 space-y-2">
          <Button variant="secondary" className="w-full" onClick={() => void downloadFile()}>
            Export JSON
          </Button>
          <Button variant="secondary" className="w-full" onClick={() => fileRef.current?.click()}>
            Import JSON
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              void onFile(file);
            }}
          />
        </div>
      </Card>
      {snapshot ? (
        <Card>
          <h2 className="font-semibold">Local safety copy</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Saved before the last replace on {formatTimestamp(snapshot.exportedAt)}. Restoring it merges that snapshot
            back in. It does not delete what you have added since.
          </p>
          <Button variant="secondary" className="mt-4 w-full" disabled={busy} onClick={() => setPending(snapshot)}>
            Review safety copy
          </Button>
        </Card>
      ) : null}
      <Card>
        <h2 className="font-semibold">On this device</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          {countPhrase(log.workouts.length, 'workout')} · {countPhrase(log.exercises.length, 'exercise')} ·{' '}
          {countPhrase(log.bodyWeights.length, 'body weight entry', 'body weight entries')}.
          Schema version {APP_SCHEMA_VERSION}. Data stays in this browser until you export it or back it up.
        </p>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          On iPhone, open this site in Safari, tap Share, then Add to Home Screen. After the first load it works
          offline.
        </p>
        <p className="mt-3 text-sm">
          <a className="text-accent" href={`${import.meta.env.BASE_URL}privacy.html`}>
            Privacy
          </a>
        </p>
      </Card>
      <RestoreDialog file={pending} busy={busy} onClose={() => setPending(null)} onConfirm={(mode) => void confirmRestore(mode)} />
    </div>
  );
}

function countPhrase(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
