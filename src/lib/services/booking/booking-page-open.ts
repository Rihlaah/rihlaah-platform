import { hasTripDeparted } from '@/lib/helpers/trip-departure';

// The public booking page renders the form only while this holds; otherwise it
// answers with the org-branded not-found page (the closed state). Card #563
// (PLAT-034): a departed trip is closed whatever the organizer's switches say.

export interface BookingPageSwitches {
  enable_booking_url: boolean | null;
  trip_is_bookable: boolean | null;
}

export function isBookingPageOpen(
  settings: BookingPageSwitches | null | undefined,
  startDate: string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!settings?.enable_booking_url || !settings.trip_is_bookable) {
    return false;
  }
  return !hasTripDeparted(startDate, now);
}
