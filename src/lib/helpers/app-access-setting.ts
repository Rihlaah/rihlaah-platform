import type { AppAccessMode } from '@/lib/types/app-access';

// Card #825: "App-toegang voor pelgrims", for the default of an organization and per trip. The days
// are kept as typed, so that a half-typed number is never saved or rounded.

export const MIN_ACCESS_DAYS = 0;
export const MAX_ACCESS_DAYS = 365;
const DEFAULT_ACCESS_DAYS = 7;
const DIGITS_ONLY = /^\d{1,3}$/;

export interface AppAccessDraft<Mode extends AppAccessMode = AppAccessMode> {
  mode: Mode;
  days: string;
}

export interface AppAccessSetting<Mode extends AppAccessMode = AppAccessMode> {
  mode: Mode;
  daysBefore: number;
}

interface StoredAccess<Mode extends AppAccessMode> {
  app_access_mode?: Mode;
  show_schedule_days_before_departure?: number;
}

export function appAccessDraftOf<Mode extends AppAccessMode>(
  stored: StoredAccess<Mode>,
): AppAccessDraft<Mode | 'days_before'> {
  return {
    mode: stored.app_access_mode ?? 'days_before',
    days: String(stored.show_schedule_days_before_departure ?? DEFAULT_ACCESS_DAYS),
  };
}

/** The number that was typed; null when it is not a whole number from 0 to 365. */
export function parseAccessDays(text: string): number | null {
  const trimmed = text.trim();
  if (!DIGITS_ONLY.test(trimmed)) {
    return null;
  }
  const days = Number(trimmed);
  return days <= MAX_ACCESS_DAYS ? days : null;
}

/** One click on − or +, kept inside 0 to 365. */
export function stepAccessDays(text: string, delta: number): string {
  const next = (parseAccessDays(text) ?? DEFAULT_ACCESS_DAYS) + delta;
  return String(Math.max(MIN_ACCESS_DAYS, Math.min(MAX_ACCESS_DAYS, next)));
}

/**
 * What to save; null: the days are not valid. The days only count for `days_before`, so with
 * another choice the stored ones stay.
 */
export function readAppAccessDraft<Mode extends AppAccessMode>(
  { mode, days }: AppAccessDraft<Mode>,
  storedDays: number | undefined,
): AppAccessSetting<Mode> | null {
  if (mode !== 'days_before') {
    return { mode, daysBefore: storedDays ?? DEFAULT_ACCESS_DAYS };
  }
  const daysBefore = parseAccessDays(days);
  return daysBefore === null ? null : { mode, daysBefore };
}
