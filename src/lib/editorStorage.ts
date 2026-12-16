import { isEmptyForm, type FormState } from './workoutForm.ts';

const PREFIX = 'mahabali.editor.';

export interface StoredEditor {
  savedAt: string;
  form: FormState;
}

function localStore(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

function sessionStore(): Storage | null {
  try {
    if (typeof sessionStorage === 'undefined') return null;
    return sessionStorage;
  } catch {
    return null;
  }
}

function key(id: string): string {
  return `${PREFIX}${id}`;
}

function isForm(value: unknown, id?: string): value is FormState {
  if (!value || typeof value !== 'object') return false;
  const form = value as FormState;
  if (typeof form.id !== 'string' || typeof form.date !== 'string' || !Array.isArray(form.exercises)) return false;
  return id == null || form.id === id;
}

function parseStored(raw: string, id?: string): StoredEditor | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return null;
    const record = parsed as Partial<StoredEditor>;
    if (typeof record.savedAt === 'string' && isForm(record.form, id)) {
      return { savedAt: record.savedAt, form: record.form };
    }
    if (isForm(parsed, id)) {
      const savedAt = typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date(0).toISOString();
      return { savedAt, form: parsed };
    }
    return null;
  } catch {
    return null;
  }
}

/** True when the on-device editor snapshot is ahead of the IndexedDB row. */
export function editorIsNewer(savedAt: string, workoutUpdatedAt: string | null): boolean {
  const saved = Date.parse(savedAt);
  if (!Number.isFinite(saved)) return false;
  if (!workoutUpdatedAt) return true;
  const current = Date.parse(workoutUpdatedAt);
  if (!Number.isFinite(current)) return true;
  return saved > current;
}

export function readEditorState(id: string): StoredEditor | null {
  const local = localStore();
  const stored = local ? parseStored(local.getItem(key(id)) ?? '', id) : null;
  if (stored) return stored;
  const legacy = sessionStore()?.getItem(key(id));
  if (!legacy) return null;
  const migrated = parseStored(legacy, id);
  if (migrated && local) {
    try {
      local.setItem(key(id), JSON.stringify(migrated));
      sessionStore()?.removeItem(key(id));
    } catch {
      // Keep the session copy if local storage is full.
    }
  }
  return migrated;
}

export function writeEditorState(form: FormState): void {
  const record: StoredEditor = { savedAt: new Date().toISOString(), form };
  try {
    localStore()?.setItem(key(form.id), JSON.stringify(record));
    sessionStore()?.removeItem(key(form.id));
  } catch {
    // A full private-mode quota should not block logging. IndexedDB still receives parsed sets.
  }
}

export function clearEditorState(id: string): void {
  try {
    localStore()?.removeItem(key(id));
    sessionStore()?.removeItem(key(id));
  } catch {
    // Ignore storage failures.
  }
}

export function listEditorStates(): StoredEditor[] {
  const store = localStore();
  if (!store) return [];
  const records: StoredEditor[] = [];
  for (let index = 0; index < store.length; index += 1) {
    const name = store.key(index);
    if (!name?.startsWith(PREFIX)) continue;
    const raw = store.getItem(name);
    if (!raw) continue;
    const stored = parseStored(raw);
    if (stored && !isEmptyForm(stored.form)) records.push(stored);
  }
  return records;
}
