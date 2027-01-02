// Card #853: a duration is shown and typed as hours and minutes (1:30) and stored as minutes.

import { MINUTES_PER_HOUR } from '@/lib/utils/time-zone/time-constants';
import { MAX_SCHEDULE_MINUTES } from '@/lib/utils/trip-schedule-settings';

export const DURATION_STEP_MINUTES = 15;

const DURATION_PATTERN = /^(\d{1,2})(?::([0-5]\d))?$/;

export function formatDuration(minutes: number): string {
  const rest = String(minutes % MINUTES_PER_HOUR).padStart(2, '0');
  return `${Math.floor(minutes / MINUTES_PER_HOUR)}:${rest}`;
}

/** The typed duration in minutes; null when it is not a duration from 0:00 to 24:00. */
export function parseDuration(text: string): number | null {
  const match = DURATION_PATTERN.exec(text.trim());
  if (!match) {
    return null;
  }
  const minutes = Number(match[1]) * MINUTES_PER_HOUR + Number(match[2] ?? 0);
  return minutes <= MAX_SCHEDULE_MINUTES ? minutes : null;
}

/** One step of a quarter, kept inside 0:00 to 24:00; an unreadable text steps from `fallback`. */
export function stepDuration(text: string, direction: 1 | -1, fallback: number): string {
  const next = (parseDuration(text) ?? fallback) + direction * DURATION_STEP_MINUTES;
  return formatDuration(Math.max(0, Math.min(MAX_SCHEDULE_MINUTES, next)));
}
