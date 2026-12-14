import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { CheckoutConflictError } from './checkout-conflict-error';

// booking_payments rows of the public Stripe checkout (card #439). The row is
// created `initiated` before the redirect, like the pay-link flow in the
// backend payment-checkout function; the webhook later marks the same row paid
// (it matches booking_id + stripe_checkout_session_id).

export interface StoredStripeSessionRow {
  id: string;
  stripe_checkout_session_id: string;
  payment_type: string;
}

export interface InitiateStripePaymentInput {
  bookingId: string;
  amount: number;
  paymentType: 'full' | 'deposit';
}

export async function fetchInitiatedStripeSessions(
  bookingId: string,
): Promise<StoredStripeSessionRow[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('booking_payments')
    .select('id, stripe_checkout_session_id, payment_type')
    .eq('booking_id', bookingId)
    .eq('payment_processor', 'stripe')
    .eq('stripe_status', 'initiated')
    .not('stripe_checkout_session_id', 'is', null)
    .order('created_at', { ascending: false });
  if (error) {
    throw new Error(`booking_payments lookup failed: ${error.message}`);
  }
  return (data ?? []) as StoredStripeSessionRow[];
}

export async function markStripeSessionRowExpired(rowId: string): Promise<void> {
  const { error } = await getSupabaseAdmin()
    .from('booking_payments')
    .update({ stripe_status: 'expired' })
    .eq('id', rowId)
    .eq('stripe_status', 'initiated');
  if (error) {
    console.warn('[booking/checkout] could not mark the Stripe session row expired', {
      rowId,
      message: error.message,
    });
  }
}

// p_method stays null: the webhook fills payment_provider from the booking,
// exactly as it did when it inserted the row itself.
export async function initiateStripePayment(input: InitiateStripePaymentInput): Promise<string> {
  const { data, error } = await getSupabaseAdmin().rpc('rpc_payment_initiate', {
    p_booking_id: input.bookingId,
    p_amount: input.amount,
    p_payment_type: input.paymentType,
    p_processor: 'stripe',
    p_method: null,
  });
  if (error?.message?.includes('BOOKING_NOT_PAYABLE')) {
    throw new CheckoutConflictError('BOOKING_NOT_PENDING');
  }
  if (error || !data) {
    throw new Error(`rpc_payment_initiate failed: ${error?.message ?? 'no payment id'}`);
  }
  return data as string;
}

// UC-CHAOS-031: parallel checkout calls for one booking each create an
// initiated row first; only the call whose row is the earliest recent one
// goes on to Stripe, the others refuse. A healthy call ends within seconds
// (8 s Stripe timeout), so older rows are not in-flight claims; they belong
// to stored sessions, which the stored-session step handles.
const CHECKOUT_CLAIM_WINDOW_MS = 60_000;

export async function isWinningCheckoutClaim(bookingId: string, rowId: string): Promise<boolean> {
  const since = new Date(Date.now() - CHECKOUT_CLAIM_WINDOW_MS).toISOString();
  const { data, error } = await getSupabaseAdmin()
    .from('booking_payments')
    .select('id')
    .eq('booking_id', bookingId)
    .eq('payment_processor', 'stripe')
    .eq('stripe_status', 'initiated')
    .gte('created_at', since)
    .order('created_at', { ascending: true })
    .order('id', { ascending: true })
    .limit(1);
  if (error) {
    throw new Error(`checkout claim lookup failed: ${error.message}`);
  }
  const earliest = ((data ?? []) as { id: string }[])[0];
  return !earliest || earliest.id === rowId;
}

export async function attachStripeSession(rowId: string, sessionId: string): Promise<void> {
  const { error } = await getSupabaseAdmin()
    .from('booking_payments')
    .update({ stripe_checkout_session_id: sessionId })
    .eq('id', rowId);
  if (error) {
    throw new Error(`attaching the Stripe session failed: ${error.message}`);
  }
}

// The row was created a moment ago and no session exists for it: no money
// can reach it, so it is removed instead of lingering as `initiated`.
export async function discardInitiatedRow(rowId: string): Promise<void> {
  await getSupabaseAdmin()
    .from('booking_payments')
    .delete()
    .eq('id', rowId)
    .is('stripe_checkout_session_id', null);
}
