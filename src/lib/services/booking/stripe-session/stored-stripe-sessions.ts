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
// UC-CHAOS-031: the RPC claims the booking under its row lock and refuses
// with CHECKOUT_IN_PROGRESS while a parallel call is still starting its
// session, so parallel calls open one Checkout session.
export async function initiateStripePayment(input: InitiateStripePaymentInput): Promise<string> {
  const { data, error } = await getSupabaseAdmin().rpc('rpc_payment_initiate_stripe_exclusive', {
    p_booking_id: input.bookingId,
    p_amount: input.amount,
    p_payment_type: input.paymentType,
  });
  throwRefusalOf(error?.message);
  if (error || !data) {
    throw new Error(`rpc_payment_initiate failed: ${error?.message ?? 'no payment id'}`);
  }
  return data as string;
}

function throwRefusalOf(message: string | undefined): void {
  if (message?.includes('BOOKING_NOT_PAYABLE')) {
    throw new CheckoutConflictError('BOOKING_NOT_PENDING');
  }
  if (message?.includes('CHECKOUT_IN_PROGRESS')) {
    throw new CheckoutConflictError('CHECKOUT_IN_PROGRESS');
  }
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
