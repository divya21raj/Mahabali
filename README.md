# Mahabali

A personal strength-training log that runs in the browser, installs on an iPhone home screen, and keeps your history on the device. Google Drive is an optional private backup. There is no account, subscription, or server to run.

## What it does

- Log a workout while you train, or enter any past date later. The workout date is the day you trained, not the day you typed it in.
- Record weight, reps, set type (normal, warm-up, drop set), and notes. Warm-up sets are left out of volume and estimated 1RM.
- See the previous session for an exercise and start from those sets.
- Keep a built-in exercise library, add your own, and archive ones you stop using. Renaming an exercise does not break old workouts.
- Review history, weekly and monthly volume, sets by muscle group, and estimated one-rep max.
- Log body weight on any date.
- Export JSON, or back up to the hidden Google Drive app folder.

## Local development

Requirements: Node.js 22 or newer.

```bash
npm install
cp .env.example .env
npm run dev
```

Open http://localhost:5173. The app works with `VITE_GOOGLE_CLIENT_ID` left blank. Drive buttons explain what is missing, and JSON export still works.

```bash
npm test
npm run build
npm run preview
```

## Use it on an iPhone

1. Deploy the site, or open it on your phone while the dev server is reachable on your network.
2. Open it in Safari. Chrome on iOS cannot add a proper home-screen app.
3. Tap Share, then **Add to Home Screen**.
4. Open Mahabali from the icon. After that first load, workouts save offline and survive closing the app.

The installed app uses a service worker and IndexedDB. Private browsing can block or wipe that storage, so use a normal Safari tab.

## GitHub Pages

The included workflow deploys `main` to GitHub Pages. The router is hash-based (`/#/workouts`), so the static host does not need a SPA fallback.

1. Push the repository to GitHub.
2. In the repository settings, open **Pages** and set the source to **GitHub Actions**.
3. Optional: add a repository secret named `VITE_GOOGLE_CLIENT_ID` with the public OAuth client ID. The built JavaScript will contain it. That is expected for a browser app, and it is not a client secret.
4. Push to `main`. The workflow sets `VITE_BASE` to `/<repository-name>/`.

For a user site at `https://<user>.github.io/` (not a project path), change `VITE_BASE` in `.github/workflows/pages.yml` to `/`.

In Google Cloud, add the Pages origin, for example `https://<user>.github.io`, as an authorized JavaScript origin.

## Google Drive

Drive uses Google Identity Services in the browser. The only credential is the public OAuth client ID. Do not copy the client secret from Google Cloud into this project.

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create a project. The free tier is enough.
2. Enable the **Google Drive API**.
3. Configure the OAuth consent screen as **External**. Add yourself as a test user. While the app is in testing, only those users can connect, and Google may show an unverified-app warning. That is normal for a personal tool.
4. Add the scope `https://www.googleapis.com/auth/drive.appdata`. This scope can only see this app’s hidden Drive folder, not the rest of your Drive.
5. Create an OAuth client ID of type **Web application**.
6. Add authorized JavaScript origins:
   - `http://localhost:5173`
   - your GitHub Pages origin, such as `https://<user>.github.io`
7. Put the client ID in `.env` as `VITE_GOOGLE_CLIENT_ID` and restart the dev server. For Pages, store the same value in the `VITE_GOOGLE_CLIENT_ID` secret and redeploy.

In the app, open Settings and choose **Connect Google Drive**. You can back up manually, restore, or turn on a backup after each saved workout. A failed backup does not undo the workout. The access token lives in `sessionStorage` and expires after about an hour, so a later backup may ask you to connect again.

Backups are two JSON files in the app data folder:

- `mahabali-backup.json` is the latest backup.
- `mahabali-backup-previous.json` is the previous cloud file. Mahabali writes that copy before it replaces the current file.

They do not appear in the normal Drive file list. Use **Export JSON** when you want a file you can see and store yourself.

### Restore rules

Every backup includes `schemaVersion`, `exportedAt`, and the full set of exercises, workouts, sets, body weight entries, and settings. Mahabali checks that shape before writing anything.

- **Merge** keeps records that exist only on this device. When the same id exists in both places, the newer `updatedAt` wins. Nothing is deleted.
- **Replace** removes local records that are not in the file. Before it does that, the current database is saved on the device as a safety copy you can review from Settings.
- A backup from a newer schema is rejected until you update the app.
- Duplicate ids inside one file keep the newer record, and the dialog tells you that happened.

## Data

IndexedDB (via Dexie) stores the data in a database named `mahabali`.

| Record | Role |
| --- | --- |
| Exercise | Stable id, name, muscle group, equipment. Archiving hides it from the picker. |
| Workout | `date` is `YYYY-MM-DD` in your local calendar. `createdAt` is when the record was first saved, in UTC. |
| Workout exercise | Links a workout to an exercise id and stores order. |
| Set | Weight as entered, plus `kg` or `lb`, reps, and set type. |
| Body weight | One entry per date. Logging the same date again updates it. |
| Settings | Unit, theme, and backup status. |

History is sorted by workout date. On the same day, a later start time comes first. Several workouts can share a date. There is no limit on how far back a date can be.

`source` and `externalId` on a workout are reserved so a future importer, such as WHOOP, can attach an external session without changing exercises or sets. That import is not built.

Dexie schema changes belong in `src/db/db.ts` as a new `version(n)`. If the JSON backup shape changes, increase `APP_SCHEMA_VERSION` in `src/lib/backup.ts` and convert older files before they are validated.

## Progression

Estimated one-rep max uses the Epley formula:

`weight × (1 + reps ÷ 30)`

A set of 1 rep is shown as the weight you lifted, not as an estimate. Warm-up sets are excluded from volume, working-weight charts, and estimated 1RM. Drop sets are included.

Weights are stored exactly as you entered them, with the unit you were using. The screen converts them when your preferred unit is different.

## Project layout

```text
src/db          IndexedDB schema and save/load
src/lib         Dates, units, metrics, backup validation, Drive client
src/pages       Dashboard, logging, history, exercises, progress, settings
src/components  Shared layout and controls
```

The logging screen is `src/pages/WorkoutFormPage.tsx`. Drafts save on this device while you type. Completing a workout is explicit. Editing a completed workout asks before discarding unsaved changes.
