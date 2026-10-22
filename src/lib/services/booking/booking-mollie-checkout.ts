import { toMollieMethod } from '@/lib/services/payments/mollie/method-map';
import {
  getMolliePaymentSnapshot,
  startMollieCheckout,
} from '@/lib/services/payments/mollie-checkout-adapter';
import {
  MollieDisconnectedError,
  MollieNotReadyError,
  MollieTransientError,
  MollieValidationError,
  PaymentConfigError,
} from '@/lib/services/payments/types';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { ONLINE_PAYMENT_UNAVAILABLE_MESSAGE } from '@/lib/utils/payment-method-options';

import {
  BookingConfigError,
  BookingConflictError,
  BookingUpstreamError,
  BookingValidationError,
} from './booking-errors';

import type { CheckoutResult } from './booking-types';
import type { MollieCheckoutInput } from '@/lib/services/payments/mollie-checkout-adapter';

// The Mollie branch of processCheckout (plan v3 §2.3, card #307):
//   1. reuse a still-open Mollie payment for the same amount/type/method, or
//   2. insert the `initiated` booking_payments row (rpc_payment_initiate),
//      create the Mollie payment and attach its tr_ id to that row.
// Mollie only returns the tr_ id, so the row must exist before the redirect —
// the webhook finds the booking through it.

const UPSTREAM_UNAVAILABLE_MESSAGE =
  'Betaalprovider tijdelijk niet bereikbaar, probeer het opnieuw.';
const MOLLIE_REJECTED_MESSAGE = 'De betaling kon niet worden aangemaakt. Probeer het opnieuw.';

export type MollieBookingCheckoutInput = Omit<MollieCheckoutInput, 'paymentId'>;

interface PaymentRequest {
  amount: number;
  paymentType: 'full' | 'deposit';
  method: string | null;
}

interface InitiatedPaymentRow {
  external_payment_id: string;
  amount: number | string;
  payment_type: string;
  payment_provider: string | null;
}

export async function runMollieCheckout(
  input: MollieBookingCheckoutInput,
): Promise<CheckoutResult> {
  try {
    const request = describePaymentRequest(input);
    const reusable = await findReusableCheckout(input, request);
    return reusable ?? (await createMollieCheckout(input, request));
  } catch (error) {
    throw toBookingError(error);
  }
}

// The organiser-facing reason ("Mollie is nog niet gekoppeld…") stays in the
// log; the pilgrim gets a sentence they can act on.
function pilgrimFacingNotReadyError(code: string, detail: string): BookingValidationError {
  console.warn(`[booking/checkout] Mollie not ready (${code}): ${detail}`);
  return new BookingValidationError(ONLINE_PAYMENT_UNAVAILABLE_MESSAGE);
}

export function toBookingError(error: unknown): unknown {
  if (error instanceof MollieNotReadyError) {
    return pilgrimFacingNotReadyError(error.code, error.message);
  }
  if (error instanceof MollieTransientError) {
    return new BookingUpstreamError(UPSTREAM_UNAVAILABLE_MESSAGE);
  }
  if (error instanceof MollieValidationError) {
    console.error('[booking/checkout] Mollie rejected the payment:', error.message);
    return new BookingValidationError(MOLLIE_REJECTED_MESSAGE);
  }
  if (error instanceof MollieDisconnectedError) {
    return pilgrimFacingNotReadyError('MOLLIE_DISCONNECTED', error.message);
  }
  if (error instanceof PaymentConfigError) {
    console.error('[booking/checkout] Mollie configuration error:', error.message);
    return new BookingConfigError('Mollie is not configured');
  }
  return error;
}

function describePaymentRequest(input: MollieBookingCheckoutInput): PaymentRequest {
  return {
    amount: input.paymentAmount,
    paymentType: input.paymentMethod === 'deposit' ? 'deposit' : 'full',
    method: toMollieMethod(input.booking.payment_provider),
  };
}

async function findReusableCheckout(
  input: MollieBookingCheckoutInput,
  request: PaymentRequest,
): Promise<CheckoutResult | null> {
  const row = await fetchLatestInitiatedPayment(input.booking.id);
  if (!row || !matchesRequest(row, request)) {
    return null;
  }
  const snapshot = await getMolliePaymentSnapshot(
    input.booking.organization_id,
    row.external_payment_id,
  );
  if (snapshot.normalized !== 'initiated' || !snapshot.checkoutUrl) {
    return null;
  }
  return { url: snapshot.checkoutUrl, session_id: row.external_payment_id };
}

async function fetchLatestInitiatedPayment(bookingId: string): Promise<InitiatedPaymentRow | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('booking_payments')
    .select('external_payment_id, amount, payment_type, payment_provider')
    .eq('booking_id', bookingId)
    .eq('payment_processor', 'mollie')
    .eq('stripe_status', 'initiated')
    .not('external_payment_id', 'is', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    throw new Error(`booking_payments lookup failed: ${error.message}`);
  }
  return data as InitiatedPaymentRow | null;
}

function matchesRequest(row: InitiatedPaymentRow, request: PaymentRequest): boolean {
  return (
    Number(row.amount) === request.amount &&
    row.payment_type === request.paymentType &&
    (row.payment_provider ?? null) === request.method
  );
}

async function createMollieCheckout(
  input: MollieBookingCheckoutInput,
  request: PaymentRequest,
): Promise<CheckoutResult> {
  const paymentId = await initiatePayment(input.booking.id, request);
  const outcome = await startMollieCheckout({ ...input, paymentId });
  await attachExternalPayment(paymentId, outcome.externalId, outcome.externalStatus);
  return { url: outcome.url, session_id: outcome.externalId };
}

async function initiatePayment(bookingId: string, request: PaymentRequest): Promise<string> {
  const { data, error } = await getSupabaseAdmin().rpc('rpc_payment_initiate', {
    p_booking_id: bookingId,
    p_amount: request.amount,
    p_payment_type: request.paymentType,
    p_processor: 'mollie',
    p_method: request.method,
  });
  if (error?.message?.includes('BOOKING_NOT_PAYABLE')) {
    throw new BookingConflictError('Payment already initiated or completed');
  }
  if (error || !data) {
    throw new Error(`rpc_payment_initiate failed: ${error?.message ?? 'no payment id'}`);
  }
  return data as string;
}

async function attachExternalPayment(
  paymentId: string,
  externalId: string,
  externalStatus: string,
): Promise<void> {
  const { error } = await getSupabaseAdmin().rpc('rpc_payment_attach_external', {
    p_payment_id: paymentId,
    p_external_id: externalId,
    p_external_status: externalStatus,
  });
  if (error) {
    throw new Error(`rpc_payment_attach_external failed: ${error.message}`);
  }
}
