import { calculateDurationDays } from '@/lib/services/booking/room-type-grouping';

import type { SiteTripRow } from '@/lib/repositories/sites/site-trip-repository';

// Card #756: the fields of a trip every site API answer shares.

export interface SiteTripBasics {
  id: string;
  slug: string;
  name: string;
  start_date: string | null;
  end_date: string | null;
  duration_days: number | null;
  description: string | null;
  is_sold_out: boolean;
}

function durationOf(trip: SiteTripRow): number | null {
  return trip.start_date && trip.end_date
    ? calculateDurationDays(trip.start_date, trip.end_date)
    : null;
}

export function toTripBasics(
  trip: SiteTripRow & { slug: string },
  isSoldOut: boolean | null | undefined,
): SiteTripBasics {
  return {
    id: trip.id,
    slug: trip.slug,
    name: trip.trip_name,
    start_date: trip.start_date ?? null,
    end_date: trip.end_date ?? null,
    duration_days: durationOf(trip),
    description: trip.description ?? null,
    is_sold_out: isSoldOut ?? false,
  };
}
