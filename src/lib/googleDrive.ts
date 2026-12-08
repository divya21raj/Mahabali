import { parseBackup, type BackupFile } from './backup.ts';

const TOKEN_KEY = 'mahabali.googleToken';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const CURRENT_NAME = 'mahabali-backup.json';
const PREVIOUS_NAME = 'mahabali-backup-previous.json';

interface StoredToken {
  accessToken: string;
  expiresAt: number;
}

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface TokenError {
  type?: string;
  message?: string;
}

interface TokenClient {
  requestAccessToken: (options?: { prompt?: string }) => void;
}

interface DriveFile {
  id: string;
  name: string;
  modifiedTime?: string;
}

interface DriveList {
  files?: DriveFile[];
}

declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (response: TokenResponse) => void;
            error_callback?: (error: TokenError) => void;
          }) => TokenClient;
          revoke: (token: string, done: () => void) => void;
        };
      };
    };
  }
}

/** The OAuth client ID is public. A client secret must never be shipped in this app. */
export function googleClientId(): string {
  return import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() ?? '';
}

export function isGoogleConfigured(): boolean {
  return googleClientId().length > 0;
}

export function hasGoogleToken(): boolean {
  return readToken() !== null;
}

export function clearStoredToken(): void {
  try {
    sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // Ignore storage failures. The in-memory session is already unusable.
  }
}

export async function requestGoogleToken(interactive: boolean): Promise<string> {
  const existing = readToken();
  if (existing) return existing.accessToken;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('You are offline. Connect to the internet to reach Google Drive.');
  }
  const clientId = googleClientId();
  if (!clientId) throw new Error('Add a Google OAuth client ID before connecting Drive.');
  await loadGis();
  const oauth = window.google?.accounts.oauth2;
  if (!oauth) throw new Error('Google sign-in did not load.');

  return new Promise((resolve, reject) => {
    const client = oauth.initTokenClient({
      client_id: clientId,
      scope: DRIVE_SCOPE,
      callback: (response) => {
        if (!response.access_token || response.error) {
          reject(new Error(response.error_description || 'Google sign-in was cancelled.'));
          return;
        }
        storeToken(response.access_token, response.expires_in ?? 3600);
        resolve(response.access_token);
      },
      error_callback: (error) => {
        if (error.type === 'popup_closed') {
          reject(new Error('Google sign-in was closed before it finished.'));
          return;
        }
        if (error.type === 'popup_failed_to_open') {
          reject(new Error('The Google sign-in window was blocked. Allow popups and try again.'));
          return;
        }
        reject(new Error(error.message || 'Google sign-in failed.'));
      },
    });
    client.requestAccessToken({ prompt: interactive ? 'consent' : '' });
  });
}

export async function disconnectGoogle(): Promise<void> {
  const token = readToken();
  clearStoredToken();
  if (!token) return;
  const revoke = window.google?.accounts.oauth2.revoke;
  if (revoke) {
    await new Promise<void>((resolve) => {
      revoke(token.accessToken, () => resolve());
    });
    return;
  }
  await fetch('https://oauth2.googleapis.com/revoke', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ token: token.accessToken }),
  }).catch(() => undefined);
}

/**
 * Uploads the backup into the hidden Drive appDataFolder.
 * The previous cloud file is copied to mahabali-backup-previous.json first,
 * and that copy must succeed before the current file is replaced.
 */
export async function uploadBackup(file: BackupFile, interactive = false): Promise<void> {
  const token = await requestGoogleToken(interactive);
  const body = JSON.stringify(file);
  const current = await newestFile(token, CURRENT_NAME);
  if (current) {
    const previousBody = await downloadFile(token, current.id);
    await writeNamedFile(token, PREVIOUS_NAME, previousBody);
  }
  await writeNamedFile(token, CURRENT_NAME, body);
}

export async function downloadBackup(): Promise<BackupFile> {
  const token = await requestGoogleToken(true);
  const current = await newestFile(token, CURRENT_NAME);
  if (!current) throw new Error('No Mahabali backup was found in Google Drive yet.');
  const text = await downloadFile(token, current.id);
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('The Google Drive backup is not valid JSON.');
  }
  return parseBackup(parsed);
}

async function writeNamedFile(token: string, name: string, body: string): Promise<void> {
  const existing = await newestFile(token, name);
  if (!existing) {
    await createFile(token, name, body);
    return;
  }
  const response = await fetch(
    `https://www.googleapis.com/upload/drive/v3/files/${existing.id}?uploadType=media`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body,
    },
  );
  await assertDriveOk(response);
}

async function createFile(token: string, name: string, body: string): Promise<void> {
  const boundary = 'mahabali_boundary';
  const metadata = { name, parents: ['appDataFolder'], mimeType: 'application/json' };
  const payload = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Type: application/json',
    '',
    body,
    `--${boundary}--`,
    '',
  ].join('\r\n');
  const response = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: payload,
  });
  await assertDriveOk(response);
}

async function downloadFile(token: string, id: string): Promise<string> {
  const response = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  await assertDriveOk(response);
  return response.text();
}

async function newestFile(token: string, name: string): Promise<DriveFile | null> {
  const url = new URL('https://www.googleapis.com/drive/v3/files');
  url.searchParams.set('spaces', 'appDataFolder');
  url.searchParams.set('fields', 'files(id,name,modifiedTime)');
  url.searchParams.set('pageSize', '10');
  url.searchParams.set('q', `name = '${name}' and trashed = false`);
  const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  const body = await readJson<DriveList>(response);
  const files = body.files ?? [];
  files.sort((a, b) => (b.modifiedTime ?? '').localeCompare(a.modifiedTime ?? ''));
  return files[0] ?? null;
}

async function readJson<T>(response: Response): Promise<T> {
  await assertDriveOk(response);
  return response.json() as Promise<T>;
}

async function assertDriveOk(response: Response): Promise<void> {
  if (response.ok) return;
  let detail = '';
  try {
    const body = (await response.json()) as { error?: { message?: string } };
    detail = body.error?.message ?? '';
  } catch {
    detail = '';
  }
  if (response.status === 401) {
    clearStoredToken();
    throw new Error('Google Drive sign-in expired. Connect again, then retry the backup.');
  }
  if (response.status === 403) {
    throw new Error(
      'Google Drive refused the request. Enable the Drive API and add the drive.appdata scope on the consent screen.',
    );
  }
  throw new Error(detail || `Google Drive request failed (${response.status}).`);
}

function readToken(): StoredToken | null {
  try {
    const raw = sessionStorage.getItem(TOKEN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredToken;
    if (!parsed.accessToken || parsed.expiresAt < Date.now() + 60_000) {
      sessionStorage.removeItem(TOKEN_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function storeToken(accessToken: string, expiresIn: number): void {
  const stored: StoredToken = {
    accessToken,
    expiresAt: Date.now() + expiresIn * 1000,
  };
  sessionStorage.setItem(TOKEN_KEY, JSON.stringify(stored));
}

function loadGis(): Promise<void> {
  if (window.google?.accounts.oauth2) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-gis="true"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Could not load Google sign-in.')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.dataset.gis = 'true';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Could not load Google sign-in. Check your connection.'));
    document.head.appendChild(script);
  });
}
