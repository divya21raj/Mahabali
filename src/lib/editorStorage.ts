import type { FormState } from './workoutForm.ts';

function storage(): Storage | null {
  try {
    if (typeof sessionStorage === 'undefined') return null;
    return sessionStorage;
  } catch {
    return null;
  }
}

function key(id: string): string {
  return `mahabali.editor.${id}`;
}

export function readEditorState(id: string): FormState | null {
  const raw = storage()?.getItem(key(id));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as FormState;
    if (!parsed || parsed.id !== id || !Array.isArray(parsed.exercises) || typeof parsed.date !== 'string') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function writeEditorState(form: FormState): void {
  try {
    storage()?.setItem(key(form.id), JSON.stringify(form));
  } catch {
    // A full private-mode quota should not block logging. IndexedDB still receives parsed sets.
  }
}

export function clearEditorState(id: string): void {
  try {
    storage()?.removeItem(key(id));
  } catch {
    // Ignore storage failures.
  }
}
