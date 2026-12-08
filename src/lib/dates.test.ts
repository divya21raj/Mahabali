import { describe, expect, it } from 'vitest';
import { addDays, durationMinutes, isEarlierSession, isValidDateString, startOfWeek } from './dates.ts';

describe('calendar dates', () => {
  it('rejects impossible dates and keeps real ones', () => {
    expect(isValidDateString('2024-02-29')).toBe(true);
    expect(isValidDateString('2025-02-29')).toBe(false);
    expect(isValidDateString('2024-13-01')).toBe(false);
    expect(isValidDateString('01/02/2024')).toBe(false);
  });

  it('crosses month and leap-day boundaries in local time', () => {
    expect(addDays('2024-01-31', 1)).toBe('2024-02-01');
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDays('2025-02-28', 1)).toBe('2025-03-01');
  });

  it('starts weeks on Monday', () => {
    expect(startOfWeek('2024-12-02')).toBe('2024-12-02');
    expect(startOfWeek('2024-12-04')).toBe('2024-12-02');
    expect(startOfWeek('2024-12-01')).toBe('2024-11-25');
  });

  it('treats an earlier workout date as earlier even when it was typed in later', () => {
    const typedLater = { date: '2024-01-01', startTime: '', createdAt: '2024-06-02T00:00:00.000Z' };
    const trainedLater = { date: '2024-02-01', startTime: '', createdAt: '2024-02-01T00:00:00.000Z' };
    expect(isEarlierSession(typedLater, trainedLater)).toBe(true);
  });

  it('rolls duration past midnight', () => {
    expect(durationMinutes('23:30', '00:15')).toBe(45);
    expect(durationMinutes('', '00:15')).toBeNull();
  });
});
