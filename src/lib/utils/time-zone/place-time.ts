// Display rules for a trip time (activity, deadline, stay, transfer).
//
// A trip time is stored as a clock time at the place plus the zone of that
// place. Viewers see it on the clock of their own device: no zone badge, no
// second line. Rows without a usable zone (old data) keep the stored time.

import { DEFAULT_ORGANIZATION_TIME_ZONE } from '../date-time';
import { dateOnlyToUtcMs } from './date-only';
import { instantToWallTime, wallTimeToInstant } from './wall-time';
import { isValidTimeZone } from './zone-offset';

const CLOCK_TIME_LENGTH = 5;

export interface PlaceTimeInput {
  /** Calendar day of the event, YYYY-MM-DD. */
  date: string;
  /** Clock time at the place, HH:mm or HH:mm:ss. */
  time: string | null | undefined;
  /** IANA zone of the place; null for old data. */
  zone: string | null | undefined;
  /** Browser zone; null until it is known (server render: Amsterdam). */
  deviceZone: string | null | undefined;
}

export interface PlaceTimeView {
  /** HH:mm on the viewer's clock; '' when there is no time. */
  time: string;
  /** Calendar day (YYYY-MM-DD) of the time on the viewer's clock. */
  date: string;
}

function knownZone(zone: string | null | undefined): string | null {
  return zone && isValidTimeZone(zone) ? zone : null;
}

/** The time of a trip item on the viewer's clock, with the day it falls on there. */
export function describePlaceTime(input: PlaceTimeInput): PlaceTimeView {
  const storedTime = input.time ? input.time.slice(0, CLOCK_TIME_LENGTH) : '';
  const zone = knownZone(input.zone);
  const instant = zone && input.time ? wallTimeToInstant(input.date, input.time, zone) : null;
  if (!instant) {
    return { time: storedTime, date: input.date };
  }
  const viewerZone = knownZone(input.deviceZone) ?? DEFAULT_ORGANIZATION_TIME_ZONE;
  return instantToWallTime(instant, viewerZone);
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
  const effectiveZone = knownZone(zone) ?? 'UTC';
  const instant = time ? wallTimeToInstant(date, time, effectiveZone) : null;
  return instant ? instant.getTime() : (dateOnlyToUtcMs(date) ?? 0);
}
