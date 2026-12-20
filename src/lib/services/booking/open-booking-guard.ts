import { dutchText } from '@/lib/i18n/dutch-text';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { BookingConflictError, type LocalizedMessage } from './booking-errors';
import { expireOpenStripeCheckouts, type ReplacedBooking } from './expire-open-checkout';

const OPEN_BOOKING: LocalizedMessage = { key: 'public.apiMessages.openBooking' };

export const OPEN_BOOKING_MESSAGE = dutchText()(OPEN_BOOKING.key);

// A payment in one of these states can still end up as money received, so the
// booking behind it must not be replaced.
const MAX_EARLIER_BOOKINGS = 50;

const PAYMENT_STATUSES_THAT_BLOCK = ['processing', 'paid', 'succeeded'];

interface OpenBookingLookup {
  organizationId: string;
  tripId: string;
  email: string;
  // UC-PLAT-879: the Idempotency-Key of the request in progress. A booking made
  // with this key is the answer to this request, never an earlier booking.
  idempotencyKey?: string | null;
}

interface PendingBookingRow {
  bookings: {
    id: string;
    created_at: string;
    booking_create_requests?: { idempotency_key: string }[];
  };
}

const PLAIN_BOOKING_COLUMNS = 'bookings!inner(id, created_at)';
// The key rows come in the same statement as the bookings, so one snapshot
// tells which key made which booking.
const KEYED_BOOKING_COLUMNS =
  'bookings!inner(id, created_at, booking_create_requests(idempotency_key))';

// ilike treats % and _ as wildcards; "_" is common in e-mail addresses.
function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}

function wasMadeWithKey(
  row: PendingBookingRow,
  idempotencyKey: string | null | undefined,
): boolean {
  if (!idempotencyKey) {
    return false;
  }
  const requests = row.bookings.booking_create_requests ?? [];
  return requests.some((request) => request.idempotency_key === idempotencyKey);
}

async function fetchPendingBookings(lookup: OpenBookingLookup): Promise<ReplacedBooking[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('booking_pilgrims')
    .select(lookup.idempotencyKey ? KEYED_BOOKING_COLUMNS : PLAIN_BOOKING_COLUMNS)
    .eq('type', 'main')
    .ilike('email', escapeLikePattern(lookup.email.trim()))
    .eq('bookings.organization_id', lookup.organizationId)
    .eq('bookings.trip_id', lookup.tripId)
    .eq('bookings.booking_status', 'pending')
    .limit(MAX_EARLIER_BOOKINGS);
  if (error) {
    throw new Error(`open booking lookup failed: ${error.message}`);
  }
  return ((data ?? []) as unknown as PendingBookingRow[])
    .filter((row) => !wasMadeWithKey(row, lookup.idempotencyKey))
    .map((row) => ({
      organizationId: lookup.organizationId,
      bookingId: row.bookings.id,
      createdAt: row.bookings.created_at,
    }));
}

async function hasPaymentThatBlocks(bookingIds: string[]): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from('booking_payments')
    .select('id')
    .in('booking_id', bookingIds)
    .in('stripe_status', PAYMENT_STATUSES_THAT_BLOCK)
    .limit(1);
  if (error) {
    throw new Error(`open booking payment lookup failed: ${error.message}`);
  }
  return (data ?? []).length > 0;
}

// Cancelling releases the discount-code use the booking reserved (backend trigger).
async function cancelBookings(bookingIds: string[]): Promise<void> {
  const { error } = await getSupabaseAdmin()
    .from('bookings')
    .update({ booking_status: 'cancelled' })
    .in('id', bookingIds)
    .eq('booking_status', 'pending');
  if (error) {
    throw new Error(`cancelling the earlier booking failed: ${error.message}`);
  }
}

// A booker who retries after a failed or abandoned checkout must not be locked
// out by their own earlier attempt (cards #400 and #319): an earlier unpaid
// pending booking for the same e-mail and trip is cancelled and replaced.
// One whose payment is processing or paid still refuses the new booking.
export async function supersedeOpenBookingsForEmail(lookup: OpenBookingLookup): Promise<void> {
  if (!lookup.email.trim()) {
    return;
  }
  const earlierBookings = await fetchPendingBookings(lookup);
  if (earlierBookings.length === 0) {
    return;
  }
  const bookingIds = earlierBookings.map((booking) => booking.bookingId);
  if (await hasPaymentThatBlocks(bookingIds)) {
    throw new BookingConflictError(OPEN_BOOKING);
  }
  await cancelBookings(bookingIds);
  await expireOpenStripeCheckouts(earlierBookings);
}

// "Nieuwe boeking starten" on the pending-booking notice (card #452): the
// same rule for one booking. Returns false (nothing changed) when a payment
// of the booking is processing or paid.
export async function cancelUnpaidPendingBooking(booking: ReplacedBooking): Promise<boolean> {
  if (await hasPaymentThatBlocks([booking.bookingId])) {
    return false;
  }
  await cancelBookings([booking.bookingId]);
  await expireOpenStripeCheckouts([booking]);
  return true;
}
