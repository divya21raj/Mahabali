/** Calendar dates are YYYY-MM-DD in the user's local timezone, never UTC day boundaries. */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export interface SessionStamp {
  date: string;
  startTime: string;
  createdAt: string;
}

export type TimeRange = '1M' | '3M' | '1Y' | 'all';

export function todayDateString(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isValidDateString(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  if (year === undefined || month === undefined || day === undefined) return false;
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

export function isValidTimeString(value: string): boolean {
  return value === '' || TIME_RE.test(value);
}

export function parseLocalDate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1);
}

export function addDays(value: string, days: number): string {
  const date = parseLocalDate(value);
  date.setDate(date.getDate() + days);
  return todayDateString(date);
}

/** Monday-start week, based on the local calendar date. */
export function startOfWeek(value: string): string {
  const date = parseLocalDate(value);
  const weekday = date.getDay();
  const offset = weekday === 0 ? -6 : 1 - weekday;
  date.setDate(date.getDate() + offset);
  return todayDateString(date);
}

export function startOfMonth(value: string): string {
  return `${value.slice(0, 7)}-01`;
}

export function addMonths(monthStart: string, count: number): string {
  const date = parseLocalDate(monthStart);
  date.setMonth(date.getMonth() + count);
  return todayDateString(date);
}

export function enumerateWeeks(start: string, end: string): string[] {
  const weeks: string[] = [];
  let cursor = startOfWeek(start);
  const last = startOfWeek(end);
  while (cursor <= last && weeks.length < 600) {
    weeks.push(cursor);
    cursor = addDays(cursor, 7);
  }
  return weeks;
}

export function enumerateMonths(start: string, end: string): string[] {
  const months: string[] = [];
  let cursor = startOfMonth(start);
  const last = startOfMonth(end);
  while (cursor <= last && months.length < 240) {
    months.push(cursor);
    cursor = addMonths(cursor, 1);
  }
  return months;
}

export function rangeBounds(
  range: TimeRange,
  today: string,
  earliest: string,
  latest: string,
): { start: string; end: string } {
  const end = latest > today ? latest : today;
  if (range === 'all') {
    return { start: earliest < end ? earliest : end, end };
  }
  const days = range === '1M' ? 30 : range === '3M' ? 90 : 365;
  return { start: addDays(today, -days), end };
}

export function durationMinutes(start: string, end: string): number | null {
  if (!start || !end || !TIME_RE.test(start) || !TIME_RE.test(end)) return null;
  const [startHour, startMinute] = start.split(':').map(Number);
  const [endHour, endMinute] = end.split(':').map(Number);
  if (
    startHour === undefined ||
    startMinute === undefined ||
    endHour === undefined ||
    endMinute === undefined
  ) {
    return null;
  }
  let minutes = endHour * 60 + endMinute - (startHour * 60 + startMinute);
  if (minutes < 0) minutes += 24 * 60;
  return minutes;
}

/**
 * A session is earlier when its workout date is earlier.
 * Same-day order uses start time when both have one, then createdAt.
 */
export function isEarlierSession(a: SessionStamp, b: SessionStamp): boolean {
  if (a.date !== b.date) return a.date < b.date;
  if (a.startTime && b.startTime && a.startTime !== b.startTime) return a.startTime < b.startTime;
  return a.createdAt < b.createdAt;
}

/** Newest workout date first. Same day: later start time first, then later createdAt. */
export function compareSessionsDesc(a: SessionStamp, b: SessionStamp): number {
  if (isEarlierSession(a, b)) return 1;
  if (isEarlierSession(b, a)) return -1;
  return 0;
}
