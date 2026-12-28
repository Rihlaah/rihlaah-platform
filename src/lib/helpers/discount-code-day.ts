import { DEFAULT_ORGANIZATION_TIME_ZONE, parseDateOnly } from '@/lib/utils/date-time';
import { instantToWallTime } from '@/lib/utils/time-zone/wall-time';

// A discount code is valid on whole Dutch calendar days. The database decides
// with (starts_at AT TIME ZONE 'Europe/Amsterdam')::date against today in
// Amsterdam (fn_apply_discount_code), so every screen reads the dates the same
// way instead of in the visitor's zone (card #681, bug 10).

/** The Dutch calendar day (YYYY-MM-DD) a code's start or end date falls on. */
export function discountCodeDay(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  if (parseDateOnly(value)) {
    return value;
  }
  const instant = new Date(value);
  if (Number.isNaN(instant.getTime())) {
    return null;
  }
  return instantToWallTime(instant, DEFAULT_ORGANIZATION_TIME_ZONE).date;
}

/** Today as a Dutch calendar day (YYYY-MM-DD). */
export function dutchToday(now: Date = new Date()): string {
  return instantToWallTime(now, DEFAULT_ORGANIZATION_TIME_ZONE).date;
}
