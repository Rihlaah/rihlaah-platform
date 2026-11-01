/**
 * The one rule for "this trip is archived" (card #467 / #506): the stored
 * status says so, OR the trip's end date lies before today in the
 * organization's time zone. `trips.status` is only recalculated on edits, so
 * the date half catches trips whose end date simply passed.
 */

export const DEFAULT_TRIP_TIME_ZONE = 'Europe/Amsterdam';

const ARCHIVED_STATUS = 'archived';
const ISO_DATE_LENGTH = 10;

export interface ArchivableTrip {
  status?: string | null;
  end_date?: string | null;
}

/** Today's calendar date (`YYYY-MM-DD`) in `timeZone`. */
export function todayInTimeZone(now: Date = new Date(), timeZone = DEFAULT_TRIP_TIME_ZONE): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

function hasEndDateBefore(endDate: string | null | undefined, today: string): boolean {
  if (!endDate) {
    return false;
  }
  return endDate.slice(0, ISO_DATE_LENGTH) < today;
}

export function isTripArchived(
  trip: ArchivableTrip | null | undefined,
  now: Date = new Date(),
  timeZone = DEFAULT_TRIP_TIME_ZONE,
): boolean {
  if (!trip) {
    return false;
  }
  if (trip.status === ARCHIVED_STATUS) {
    return true;
  }
  return hasEndDateBefore(trip.end_date, todayInTimeZone(now, timeZone));
}

/**
 * Card #562: true when `endDate` lies before today in `timeZone`, i.e. a trip
 * created with it would be archived from the start.
 */
export function isTripEndDateInPast(
  endDate: string | null | undefined,
  now: Date = new Date(),
  timeZone = DEFAULT_TRIP_TIME_ZONE,
): boolean {
  return hasEndDateBefore(endDate, todayInTimeZone(now, timeZone));
}

/** The trip with `status` set to 'archived' when the archived rule applies. */
export function withEffectiveTripStatus<T extends ArchivableTrip>(trip: T, now?: Date): T {
  return isTripArchived(trip, now) ? { ...trip, status: ARCHIVED_STATUS } : trip;
}
