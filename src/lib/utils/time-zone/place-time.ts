// Display rules for a trip time (activity, deadline, stay, transfer).
//
// A trip time is stored as a clock time at the place plus the zone of that
// place. Everybody sees it on the clock of the place (card #832), never on the
// clock of their own device. Rows without a usable zone (old data) keep the
// stored time and are not said to be local.

import { dateOnlyToUtcMs } from './date-only';
import { wallTimeToInstant } from './wall-time';
import { isValidTimeZone } from './zone-offset';

const CLOCK_TIME_LENGTH = 5;

/** HH:mm of a stored clock time (HH:mm or HH:mm:ss); '' when there is no time. */
export function placeClockTime(time: string | null | undefined): string {
  return time ? time.slice(0, CLOCK_TIME_LENGTH) : '';
}

/** Whether the zone of the place is known, so that its time can be called local. */
export function hasPlaceZone(zone: string | null | undefined): zone is string {
  return Boolean(zone) && isValidTimeZone(zone as string);
}

/**
 * Sort key of an activity: the instant of its date and time in its zone.
 * A null zone (old data) keeps today's behaviour: plain wall-time order.
 */
export function activityInstantMs(
  date: string,
  time: string | null | undefined,
  zone: string | null | undefined,
): number {
  const effectiveZone = hasPlaceZone(zone) ? zone : 'UTC';
  const instant = time ? wallTimeToInstant(date, time, effectiveZone) : null;
  return instant ? instant.getTime() : (dateOnlyToUtcMs(date) ?? 0);
}
