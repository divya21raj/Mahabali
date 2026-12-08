import { useState } from 'react';
import { isValidDateString, todayDateString } from '../lib/dates.ts';
import { Button, inputClass } from './ui.tsx';

export function DatePrompt({
  open,
  title,
  message,
  confirmLabel,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  onClose: () => void;
  onConfirm: (date: string) => void;
}) {
  if (!open) return null;
  return (
    <DatePromptForm title={title} message={message} confirmLabel={confirmLabel} onClose={onClose} onConfirm={onConfirm} />
  );
}

function DatePromptForm({
  title,
  message,
  confirmLabel,
  onClose,
  onConfirm,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  onClose: () => void;
  onConfirm: (date: string) => void;
}) {
  const [date, setDate] = useState(() => todayDateString());

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="date-prompt-title"
        className="w-full max-w-sm rounded-3xl bg-surface p-5"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="date-prompt-title" className="text-lg font-semibold">
          {title}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">{message}</p>
        <label className="mt-4 block">
          <span className="mb-1.5 block text-sm font-medium text-muted">Workout date</span>
          <input type="date" value={date} onChange={(event) => setDate(event.target.value)} className={inputClass} />
        </label>
        <div className="mt-5 flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button className="flex-1" disabled={!isValidDateString(date)} onClick={() => onConfirm(date)}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
