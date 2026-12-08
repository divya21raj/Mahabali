import { useState } from 'react';
import type { BackupFile, RestoreMode } from '../lib/backup.ts';
import { formatTimestamp } from '../lib/format.ts';
import { Button } from './ui.tsx';

export function RestoreDialog({
  file,
  busy,
  onClose,
  onConfirm,
}: {
  file: BackupFile | null;
  busy: boolean;
  onClose: () => void;
  onConfirm: (mode: RestoreMode) => void;
}) {
  if (!file) return null;
  return <RestoreDialogForm key={file.exportedAt} file={file} busy={busy} onClose={onClose} onConfirm={onConfirm} />;
}

function RestoreDialogForm({
  file,
  busy,
  onClose,
  onConfirm,
}: {
  file: BackupFile;
  busy: boolean;
  onClose: () => void;
  onConfirm: (mode: RestoreMode) => void;
}) {
  const [confirmReplace, setConfirmReplace] = useState(false);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="restore-title"
        className="w-full max-w-sm rounded-3xl bg-surface p-5"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="restore-title" className="text-lg font-semibold">
          {confirmReplace ? 'Replace workouts on this device?' : 'Restore backup'}
        </h2>
        {confirmReplace ? (
          <p className="mt-2 text-sm leading-relaxed text-muted">
            This removes local workouts that are not in the backup. A snapshot of the current data is saved on this
            device first, so you can recover it from Settings.
          </p>
        ) : (
          <>
            <p className="mt-2 text-sm leading-relaxed text-muted">Exported {formatTimestamp(file.exportedAt)}.</p>
            <ul className="mt-3 space-y-1 text-sm">
              <li>{file.data.workouts.length} workouts</li>
              <li>{file.data.exercises.length} exercises</li>
              <li>{file.data.sets.length} sets</li>
              <li>{file.data.bodyWeights.length} body weight entries</li>
            </ul>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Merge keeps records that exist only on this device. When the same record is in both places, the newer edit
              wins. Nothing is deleted.
            </p>
          </>
        )}
        <div className="mt-5 flex flex-col gap-2">
          {confirmReplace ? (
            <>
              <Button variant="danger" disabled={busy} onClick={() => onConfirm('replace')}>
                Replace local data
              </Button>
              <Button variant="secondary" disabled={busy} onClick={() => setConfirmReplace(false)}>
                Back
              </Button>
            </>
          ) : (
            <>
              <Button disabled={busy} onClick={() => onConfirm('merge')}>
                Merge
              </Button>
              <Button variant="secondary" disabled={busy} onClick={() => setConfirmReplace(true)}>
                Replace instead
              </Button>
              <Button variant="ghost" disabled={busy} onClick={onClose}>
                Cancel
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
