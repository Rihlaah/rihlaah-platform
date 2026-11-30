import { isTripArchived } from '@/lib/helpers/trip-archive';
import { hasTripDeparted } from '@/lib/helpers/trip-departure';

import { BOOKING_CANCELLED_TEXT, TRIP_LOCKED_TEXT } from './amendment-copy';

/** The booking-detail fields the "Boeking wijzigen" button decides on. */
export interface AmendableBooking {
  booking_status: string;
  trip: {
    start_date?: string | null;
    end_date?: string | null;
    status?: string | null;
  } | null;
}

/**
 * Card #646 §1: why the booking cannot be amended, or null when it can. The
 * trip has departed when its start date is today or earlier (Europe/Amsterdam);
 * archived = `trip.status` or an end date in the past (same rules as the server).
 */
export function amendmentBlockReason(booking: AmendableBooking, now?: Date): string | null {
  if (booking.booking_status === 'cancelled') {
    return BOOKING_CANCELLED_TEXT;
  }
  const trip = booking.trip;
  if (trip && (isTripArchived(trip, now) || hasTripDeparted(trip.start_date, now))) {
    return TRIP_LOCKED_TEXT;
  }
  return null;
}
