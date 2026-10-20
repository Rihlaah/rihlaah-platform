import { isBookingResultCookieValid } from '@/lib/services/booking/booking-result-cookie';
import { getBookingStripeClient } from '@/lib/services/payments/stripe-checkout-adapter';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

// The post-payment result pages (/booking/success, /booking/cancel) show a
// booking summary. A bare booking id is not enough to see it: the caller must
// also hold one of the proofs the checkout hands out.

export interface BookingResultProof {
  sessionId?: string;
  token?: string;
  paymentId?: string;
  cookie?: string;
}

export interface BookingResultSubject {
  id: string;
  organization_id: string;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function hasBookingResultAccess(
  booking: BookingResultSubject,
  proof: BookingResultProof,
): Promise<boolean> {
  if (proof.cookie && isBookingResultCookieValid(booking.id, proof.cookie)) {
    return true;
  }
  if (proof.token && (await isCompletionTokenOfBooking(booking.id, proof.token))) {
    return true;
  }
  if (proof.paymentId && (await isPaymentOfBooking(booking.id, proof.paymentId))) {
    return true;
  }
  return Boolean(proof.sessionId) && (await isSessionOfBooking(booking, proof.sessionId!));
}

async function isCompletionTokenOfBooking(bookingId: string, token: string): Promise<boolean> {
  const { data } = await getSupabaseAdmin()
    .from('booking_completion_tokens')
    .select('id')
    .eq('booking_id', bookingId)
    .eq('token', token)
    .gt('expires_at', new Date().toISOString())
    .limit(1)
    .maybeSingle();
  return Boolean(data);
}

async function isPaymentOfBooking(bookingId: string, paymentId: string): Promise<boolean> {
  if (!UUID_PATTERN.test(paymentId)) {
    return false;
  }
  const { data } = await getSupabaseAdmin()
    .from('booking_payments')
    .select('id')
    .eq('id', paymentId)
    .eq('booking_id', bookingId)
    .maybeSingle();
  return Boolean(data);
}

async function isSessionOfBooking(
  booking: BookingResultSubject,
  sessionId: string,
): Promise<boolean> {
  const stripeAccountId = await fetchStripeAccountId(booking.organization_id);
  if (!stripeAccountId) {
    return false;
  }
  try {
    const session = await getBookingStripeClient().checkout.sessions.retrieve(
      sessionId,
      {},
      { stripeAccount: stripeAccountId },
    );
    return session.metadata?.booking_id === booking.id;
  } catch {
    return false;
  }
}

async function fetchStripeAccountId(organizationId: string): Promise<string | null> {
  const { data } = await getSupabaseAdmin()
    .from('organizations')
    .select('stripe_account_id')
    .eq('id', organizationId)
    .maybeSingle();
  return (data as { stripe_account_id: string | null } | null)?.stripe_account_id ?? null;
}
