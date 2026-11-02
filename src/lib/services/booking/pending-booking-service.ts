import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { isCashBooking } from './booking-result-state';
import { cancelUnpaidPendingBooking } from './open-booking-guard';
import { parsePendingBookingCookie } from './pending-booking-cookie';

import type { BookingResultSource } from './booking-result-state';

// What the public booking page does with the pending-booking cookie
// (card #452). Only an online booking that is still pending and unpaid
// counts: a cash booking is complete for the booker, a paid one is done.

export interface PendingBookingNotice {
  bookingId: string;
  paymentMethod: 'full' | 'deposit';
}

export type DiscardPendingBookingOutcome =
  'cancelled' | 'nothing_to_cancel' | 'payment_in_progress';

interface PendingBookingRow extends BookingResultSource {
  id: string;
  trip_id: string;
  organization_id: string;
  created_at: string;
}

async function fetchBooking(bookingId: string): Promise<PendingBookingRow | null> {
  const { data } = await getSupabaseAdmin()
    .from('bookings')
    .select(
      'id, trip_id, organization_id, created_at, booking_status, payment_status, payment_method, payment_provider',
    )
    .eq('id', bookingId)
    .maybeSingle();
  return data as PendingBookingRow | null;
}

function isAwaitingOnlinePayment(booking: PendingBookingRow): boolean {
  return (
    booking.booking_status === 'pending' &&
    booking.payment_status === 'unpaid' &&
    !isCashBooking(booking)
  );
}

async function fetchOpenBookingOfCookie(
  cookieValue: string | undefined,
): Promise<PendingBookingRow | null> {
  const reference = parsePendingBookingCookie(cookieValue);
  if (!reference) {
    return null;
  }
  const booking = await fetchBooking(reference.bookingId);
  const isSameTrip = booking?.trip_id === reference.tripId;
  return booking && isSameTrip && isAwaitingOnlinePayment(booking) ? booking : null;
}

export async function findPendingBookingNotice(
  cookieValue: string | undefined,
  tripId: string,
): Promise<PendingBookingNotice | null> {
  const booking = await fetchOpenBookingOfCookie(cookieValue);
  if (!booking || booking.trip_id !== tripId) {
    return null;
  }
  const paymentMethod = booking.payment_method === 'deposit' ? 'deposit' : 'full';
  return { bookingId: booking.id, paymentMethod };
}

export async function discardPendingBooking(
  cookieValue: string | undefined,
): Promise<DiscardPendingBookingOutcome> {
  const booking = await fetchOpenBookingOfCookie(cookieValue);
  if (!booking) {
    return 'nothing_to_cancel';
  }
  const cancelled = await cancelUnpaidPendingBooking({
    organizationId: booking.organization_id,
    bookingId: booking.id,
    createdAt: booking.created_at,
  });
  return cancelled ? 'cancelled' : 'payment_in_progress';
}
