import { describe, expect, it } from 'vitest';
import { backupIsDue } from './sync.ts';

const day = 24 * 60 * 60 * 1000;

describe('weekly backup', () => {
  it('is due when there has never been a backup', () => {
    expect(backupIsDue(null, Date.parse('2026-12-15T00:00:00.000Z'))).toBe(true);
  });

  it('waits until seven days after the last success', () => {
    const now = Date.parse('2026-12-15T00:00:00.000Z');
    expect(backupIsDue(new Date(now - 6 * day).toISOString(), now)).toBe(false);
    expect(backupIsDue(new Date(now - 7 * day).toISOString(), now)).toBe(true);
  });
});
