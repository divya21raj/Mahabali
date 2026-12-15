import { ensureSettings, exportBackup, rememberSuccessfulBackup, updateSettings } from '../db/repository.ts';
import type { BackupFile } from '../lib/backup.ts';
import { errorMessage } from '../lib/errors.ts';
import { downloadBackup, hasGoogleToken, uploadBackup } from '../lib/googleDrive.ts';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export function backupIsDue(lastBackupAt: string | null, now = Date.now()): boolean {
  if (!lastBackupAt) return true;
  const then = Date.parse(lastBackupAt);
  if (!Number.isFinite(then)) return true;
  return now - then >= WEEK_MS;
}

export async function runManualBackup(): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('You are offline. The backup will stay on this device until you are online.');
  }
  const file = await exportBackup();
  await uploadBackup(file, true);
  await finishBackup(file);
}

/** Runs when the app opens, if weekly backup is on and the last success is at least 7 days old. */
export async function runWeeklyBackupIfDue(): Promise<void> {
  const settings = await ensureSettings();
  if (!settings.autoBackup || !settings.googleConnected) return;
  if (!backupIsDue(settings.lastBackupAt)) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    await updateSettings({
      lastBackupStatus: 'error',
      lastBackupError: 'You were offline, so the weekly backup did not run. It will try again the next time you open the app online.',
    });
    return;
  }
  if (!hasGoogleToken()) {
    await updateSettings({
      lastBackupStatus: 'needs_auth',
      lastBackupError: 'Reconnect Google Drive in Settings to run the weekly backup.',
    });
    return;
  }
  try {
    const file = await exportBackup();
    await uploadBackup(file);
    await finishBackup(file);
  } catch (error) {
    const message = errorMessage(error, 'Backup failed.');
    await updateSettings({ lastBackupStatus: 'error', lastBackupError: message });
  }
}

export async function fetchDriveBackup(): Promise<BackupFile> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('You are offline, so the Drive backup cannot be downloaded.');
  }
  return downloadBackup();
}

async function finishBackup(file: BackupFile): Promise<void> {
  await rememberSuccessfulBackup(file);
  await updateSettings({
    googleConnected: true,
    lastBackupAt: file.exportedAt,
    lastBackupStatus: 'success',
    lastBackupError: null,
  });
}
