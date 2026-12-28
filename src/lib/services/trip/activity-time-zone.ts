// Validation of the time zone of an activity (card #681). The server stores
// an IANA name and refuses everything else with INVALID_TIME_ZONE.

import { isStorableTimeZone } from '@/lib/utils/time-zone/storable-time-zone';

export const INVALID_TIME_ZONE = 'INVALID_TIME_ZONE';

/**
 * The zone to write, or undefined when the client sent none (the server then
 * fills its default on insert and keeps the stored zone on update).
 * Throws INVALID_TIME_ZONE for a zone the server would refuse.
 */
export function resolveActivityTimeZone(value: unknown): string | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  if (typeof value !== 'string' || !isStorableTimeZone(value)) {
    throw new Error(INVALID_TIME_ZONE);
  }
  return value;
}

/** True when a database error is the INVALID_TIME_ZONE refusal of the time zone triggers. */
export function isInvalidTimeZoneFailure(
  error: { message?: string; code?: string } | null | undefined,
): boolean {
  return Boolean(error?.message?.includes(INVALID_TIME_ZONE));
}
