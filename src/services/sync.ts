import { ensureSettings, exportBackup, rememberSuccessfulBackup, updateSettings } from '../db/repository.ts';
import type { BackupFile } from '../lib/backup.ts';
import { errorMessage } from '../lib/errors.ts';
import { downloadBackup, hasGoogleToken, uploadBackup } from '../lib/googleDrive.ts';

export async function runManualBackup(): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('You are offline. The backup will stay on this device until you are online.');
  }
  const file = await exportBackup();
  await uploadBackup(file, true);
  await finishBackup(file);
}

export async function runAutoBackup(): Promise<string | null> {
  const settings = await ensureSettings();
  if (!settings.autoBackup || !settings.googleConnected) return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    await updateSettings({
      lastBackupStatus: 'error',
      lastBackupError: 'You were offline, so the backup did not run.',
    });
    return 'Workout saved. Backup did not run because you are offline.';
  }
  if (!hasGoogleToken()) {
    await updateSettings({
      lastBackupStatus: 'needs_auth',
      lastBackupError: 'Reconnect Google Drive to keep backing up.',
    });
    return 'Workout saved. Reconnect Google Drive to back it up.';
  }
  try {
    const file = await exportBackup();
    await uploadBackup(file);
    await finishBackup(file);
    return null;
  } catch (error) {
    const message = errorMessage(error, 'Backup failed.');
    await updateSettings({ lastBackupStatus: 'error', lastBackupError: message });
    return `Workout saved. Backup failed: ${message}`;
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
