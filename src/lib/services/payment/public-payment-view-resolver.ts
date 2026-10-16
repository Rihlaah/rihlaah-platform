import type { PaymentStatusResult } from './payment-status-client';

// Which view the public pay-link page (/pay/[id]) shows (card #309). Stripe
// still returns with ?status=success / ?redirect_status=succeeded and keeps
// today's semantics. Mollie returns with ?return=1 for every outcome, so there
// the URL proves nothing and the pulled payment-status decides instead. A row
// the DB already records as paid always wins over any URL hint.

export type PublicPaymentView = 'cancelled' | 'already_paid' | 'overpaid' | 'success' | 'form';
export type PublicPaymentFormNotice = 'failed' | 'processing' | null;

export interface PublicPaymentSearchParams {
  status?: string;
  redirect_status?: string;
  return?: string;
}

export interface PublicPaymentViewInput {
  booking: { booking_status: string; payment_status: string };
  payment: { amount: number | string; stripe_status: string };
  outstandingBalance: number;
  searchParams: PublicPaymentSearchParams;
  pulledStatus: PaymentStatusResult | null;
}

const PAID_ROW_STATUSES = ['paid', 'succeeded'];

export function isProcessorReturn(searchParams: PublicPaymentSearchParams): boolean {
  return searchParams.return === '1';
}

function isRowPaid(input: PublicPaymentViewInput): boolean {
  return PAID_ROW_STATUSES.includes(input.payment.stripe_status);
}

function isPulledPaid(pulledStatus: PaymentStatusResult | null): boolean {
  return pulledStatus?.kind === 'found' && pulledStatus.status.normalized === 'paid';
}

// "The customer just came back from a successful payment": the URL hint for
// Stripe; for a processor return the DB row (webhook already landed) or the
// pulled status.
function hasJustPaid(input: PublicPaymentViewInput): boolean {
  const { searchParams } = input;
  if (isProcessorReturn(searchParams)) {
    return isRowPaid(input) || isPulledPaid(input.pulledStatus);
  }
  return searchParams.redirect_status === 'succeeded' || searchParams.status === 'success';
}

function isAlreadyPaid(input: PublicPaymentViewInput, justPaid: boolean): boolean {
  if (justPaid) {
    return false;
  }
  return input.booking.payment_status === 'paid' || input.outstandingBalance <= 0;
}

function isOverpaid(input: PublicPaymentViewInput): boolean {
  const paymentAmount = Number(input.payment.amount);
  return paymentAmount > input.outstandingBalance && input.outstandingBalance > 0;
}

export function resolvePublicPaymentView(input: PublicPaymentViewInput): PublicPaymentView {
  const justPaid = hasJustPaid(input);
  if (input.booking.booking_status === 'cancelled') {
    return 'cancelled';
  }
  if (isAlreadyPaid(input, justPaid)) {
    return 'already_paid';
  }
  if (isOverpaid(input)) {
    return 'overpaid';
  }
  return isRowPaid(input) || justPaid ? 'success' : 'form';
}

// The inline notice above the pay form after a processor return that did not
// end in a payment. The form stays usable: payment-checkout starts a fresh one.
export function resolvePublicPaymentFormNotice(
  input: PublicPaymentViewInput,
): PublicPaymentFormNotice {
  if (!isProcessorReturn(input.searchParams)) {
    return null;
  }
  const pulled = input.pulledStatus;
  if (!pulled) {
    return input.payment.stripe_status === 'failed' ? 'failed' : null;
  }
  if (pulled.kind === 'not_found') {
    return null;
  }
  if (pulled.kind === 'found' && pulled.status.normalized === 'failed' && !pulled.status.stale) {
    return 'failed';
  }
  return 'processing';
}
