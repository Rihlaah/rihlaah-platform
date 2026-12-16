// How an activity row reads its time. One rule for every list and screen:
// a flight programme item (category "Vlucht") keeps the clock of its own zone
// (the departure airport), like the flight cards; every other activity is
// shown on the clock of the viewer's device.

import { describeAirportTime } from './airport-time';
import { describePlaceTime } from './place-time';
import { wallTimeToInstant } from './wall-time';
import { getZoneOffsetMinutes, isValidTimeZone } from './zone-offset';

import type { Translate } from '@/lib/i18n/translate';

/** The category (`activities.activity_type`) a flight programme item has. */
export const FLIGHT_ACTIVITY_TYPE = 'Vlucht';

export function isFlightActivity(activityType: string | null | undefined): boolean {
  return activityType === FLIGHT_ACTIVITY_TYPE;
}

export interface ActivityTimeInput {
  /** Category of the activity (`activity_type`). */
  activityType: string | null | undefined;
  /** Calendar day of the activity at its place, YYYY-MM-DD. */
  date: string;
  /** Clock time at its place, HH:mm or HH:mm:ss. */
  time: string | null | undefined;
  /** IANA zone of the activity; null for old data. */
  zone: string | null | undefined;
  /** Browser zone; null until it is known. */
  deviceZone: string | null | undefined;
  /** Translator of `trips.timeZone`. */
  translate: Translate;
}

export interface ActivityTimeView {
  /** HH:mm as shown; '' when there is no time. */
  time: string;
  /** Calendar day (YYYY-MM-DD) as shown. */
  date: string;
  /** "Tijd ter plaatse (GMT+1)" under a flight time that differs from the device clock; else null. */
  zoneLine: string | null;
}

// A device in the zone of the flight reads the same clock, so the line adds
// nothing there (the prayer-time header hides its zone the same way).
function isSameOffsetAsDevice(
  input: Pick<ActivityTimeInput, 'date' | 'time' | 'zone' | 'deviceZone'>,
): boolean {
  const { zone, deviceZone, time } = input;
  if (!zone || !time || !deviceZone || !isValidTimeZone(zone) || !isValidTimeZone(deviceZone)) {
    return false;
  }
  const instant = wallTimeToInstant(input.date, time, zone);
  return (
    instant !== null &&
    getZoneOffsetMinutes(zone, instant) === getZoneOffsetMinutes(deviceZone, instant)
  );
}

/** The time of an activity row: airport clock for a flight, device clock for the rest. */
export function describeActivityTime(input: ActivityTimeInput): ActivityTimeView {
  if (!isFlightActivity(input.activityType)) {
    return { ...describePlaceTime(input), zoneLine: null };
  }
  const airport = describeAirportTime(input);
  const zoneLine = isSameOffsetAsDevice(input) ? null : airport.zoneLine;
  return { time: airport.time, date: input.date, zoneLine };
}
