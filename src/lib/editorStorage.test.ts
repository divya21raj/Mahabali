import { describe, expect, it } from 'vitest';
import { editorIsNewer } from './editorStorage.ts';

describe('editor snapshots', () => {
  it('keeps a snapshot that never reached IndexedDB', () => {
    expect(editorIsNewer('2026-12-16T12:00:00.000Z', null)).toBe(true);
  });

  it('keeps a snapshot written after the last database save', () => {
    expect(editorIsNewer('2026-12-16T12:00:01.000Z', '2026-12-16T12:00:00.000Z')).toBe(true);
  });

  it('leaves the database alone when it is already current', () => {
    expect(editorIsNewer('2026-12-16T12:00:00.000Z', '2026-12-16T12:00:00.000Z')).toBe(false);
    expect(editorIsNewer('2026-12-16T11:59:00.000Z', '2026-12-16T12:00:00.000Z')).toBe(false);
    expect(editorIsNewer('not-a-date', '2026-12-16T12:00:00.000Z')).toBe(false);
  });
});
