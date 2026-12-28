import { getBookingStripeClient } from '@/lib/services/payments/stripe-checkout-adapter';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

const STRIPE_LIST_LIMIT = 100;
const MILLISECONDS_PER_SECOND = 1000;

export interface ReplacedBooking {
  organizationId: string;
  bookingId: string;
  createdAt: string;
}

async function fetchStripeAccountId(organizationId: string): Promise<string | null> {
  const { data } = await getSupabaseAdmin()
    .from('organizations')
    .select('stripe_account_id')
    .eq('id', organizationId)
    .maybeSingle();
  return (data as { stripe_account_id: string | null } | null)?.stripe_account_id ?? null;
}

// The session id is not stored on our side, so the open sessions of the
// connected account are matched on the booking id in their metadata.
// Throws when Stripe fails: the checkout (UC-CHAOS-011/013) then starts no
// new session, as an older one might still be open.
export async function expireOpenSessionsOfBooking(
  booking: ReplacedBooking,
  stripeAccount: string,
): Promise<void> {
  const stripe = getBookingStripeClient();
  const createdSince = Math.floor(Date.parse(booking.createdAt) / MILLISECONDS_PER_SECOND);
  const { data: openSessions } = await stripe.checkout.sessions.list(
    { status: 'open', created: { gte: createdSince }, limit: STRIPE_LIST_LIMIT },
    { stripeAccount },
  );
  for (const session of openSessions) {
    if (session.metadata?.booking_id === booking.bookingId) {
      await stripe.checkout.sessions.expire(session.id, {}, { stripeAccount });
    }
  }
}

async function expireOne(booking: ReplacedBooking): Promise<void> {
  try {
    const stripeAccount = await fetchStripeAccountId(booking.organizationId);
    if (stripeAccount) {
      await expireOpenSessionsOfBooking(booking, stripeAccount);
    }
  } catch (error) {
    console.warn(
      '[booking/create] could not expire the open checkout session of the replaced booking',
      {
        bookingId: booking.bookingId,
        message: error instanceof Error ? error.message : String(error),
      },
    );
  }
}

// Best effort: a session that stays open only lets the booker pay for a
// cancelled booking, which the payment webhook already handles.
export async function expireOpenStripeCheckouts(bookings: ReplacedBooking[]): Promise<void> {
  for (const booking of bookings) {
    await expireOne(booking);
  }
}
