import { hasTripDeparted } from '@/lib/helpers/trip-departure';
import { isHajjTrip } from '@/lib/utils/trip-type';

// The public booking page renders the form only while this holds; otherwise it
// answers with the org-branded not-found page (the closed state). Card #563
// (PLAT-034): a departed trip is closed whatever the organizer's switches say.
// Card #766: a Hajj trip has no booking page at all.

export interface BookingPageSwitches {
  enable_booking_url: boolean | null;
  trip_is_bookable: boolean | null;
}

export interface BookingPageTrip {
  start_date?: string | null;
  type?: string | null;
}

export function isBookingPageOpen(
  settings: BookingPageSwitches | null | undefined,
  trip: BookingPageTrip | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!trip || isHajjTrip(trip) || !settings?.enable_booking_url || !settings.trip_is_bookable) {
    return false;
  }
  return !hasTripDeparted(trip.start_date, now);
}
