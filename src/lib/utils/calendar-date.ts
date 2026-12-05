// Calendar dates as `YYYY-MM-DD` strings (card #683, Hajj registration). Pure and time-zone safe:
// every comparison works on the date parts, never on a local Date.

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTHS_PER_YEAR = 12;
const ISO_DATE_LENGTH = 10;

interface CalendarParts {
  year: number;
  month: number;
  day: number;
}

function partsOf(value: string): CalendarParts | null {
  const match = DATE_PATTERN.exec(value);
  return match ? { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) } : null;
}

/** True for an existing day: rejects 2027-02-30 and similar. */
export function isRealCalendarDate(value: string): boolean {
  const parts = partsOf(value);
  if (!parts) {
    return false;
  }
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  return (
    date.getUTCFullYear() === parts.year &&
    date.getUTCMonth() === parts.month - 1 &&
    date.getUTCDate() === parts.day
  );
}

/** Today as YYYY-MM-DD in UTC. */
export function todayCalendarDate(now: Date = new Date()): string {
  return now.toISOString().slice(0, ISO_DATE_LENGTH);
}

/** Same-format strings compare correctly as text. */
export function isTodayOrEarlier(value: string): boolean {
  return value <= todayCalendarDate();
}

/** Completed years between a birth date and another date, or null for an invalid input. */
export function ageOnDate(birthDate: string, onDate: string): number | null {
  const birth = partsOf(birthDate);
  const on = partsOf(onDate);
  if (!birth || !on) {
    return null;
  }
  const months = (on.year - birth.year) * MONTHS_PER_YEAR + (on.month - birth.month);
  const completedMonths = on.day < birth.day ? months - 1 : months;
  return Math.floor(completedMonths / MONTHS_PER_YEAR);
}
