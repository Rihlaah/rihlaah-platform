import { isTripArchived } from '@/lib/helpers/trip-archive';
import { hasTripDeparted } from '@/lib/helpers/trip-departure';

import type { TripRow } from './amendment-trip-loader';

/** Why a trip is in the past; absent on an upcoming trip. */
export type PastTripLabel = 'departed' | 'archived';

/** Card #814: "Gearchiveerd" (status, or the end date has passed) wins from "Vertrokken". */
export function pastTripLabel(row: TripRow, now?: Date): PastTripLabel | undefined {
  if (isTripArchived(row, now)) {
    return 'archived';
  }
  return hasTripDeparted(row.start_date, now) ? 'departed' : undefined;
}

/** Card #814: upcoming trips first (soonest on top), then past trips (latest on top). */
export function sortTripChoices(rows: TripRow[], now?: Date): TripRow[] {
  const byStart = (first: TripRow, second: TripRow) =>
    (first.start_date ?? '').localeCompare(second.start_date ?? '');
  const upcoming = rows.filter((row) => !pastTripLabel(row, now)).sort(byStart);
  const past = rows.filter((row) => pastTripLabel(row, now)).sort(byStart);
  return [...upcoming, ...past.reverse()];
}
