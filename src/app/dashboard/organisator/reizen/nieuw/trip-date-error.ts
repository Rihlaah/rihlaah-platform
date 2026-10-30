import { isTripEndDateInPast } from '@/lib/helpers/trip-archive';
import { TRIP_END_DATE_IN_PAST_MESSAGE } from '@/lib/services/trip/trip-refusals';

/** Card #562: the Dutch error for an end date that already passed, else null. */
export function resolveTripDateError(endDate: string, now: Date = new Date()): string | null {
  return isTripEndDateInPast(endDate, now) ? TRIP_END_DATE_IN_PAST_MESSAGE : null;
}
