/**
 * The one rule for "this trip has departed" (card #563, PLAT-034): its start
 * date is today or earlier in the organization's time zone. A departed trip
 * is no longer bookable, whatever the organizer's booking switches say.
 */

import { DEFAULT_TRIP_TIME_ZONE, todayInTimeZone } from './trip-archive';

const ISO_DATE_LENGTH = 10;

export function hasTripDeparted(
  startDate: string | null | undefined,
  now: Date = new Date(),
  timeZone = DEFAULT_TRIP_TIME_ZONE,
): boolean {
  if (!startDate) {
    return false;
  }
  return startDate.slice(0, ISO_DATE_LENGTH) <= todayInTimeZone(now, timeZone);
}
