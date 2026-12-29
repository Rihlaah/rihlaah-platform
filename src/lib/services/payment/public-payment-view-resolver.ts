import type { PaymentStatusResult } from './payment-status-client';

// Which view the public pay-link page (/pay/[id]) shows (cards #309, #445).
// A return URL proves nothing: Stripe's ?status=success /
// ?redirect_status=succeeded and Mollie's ?return=1 only say "the customer
// came back". The stored row (or the payment-status pull, which reads the DB
// and asks Mollie) decides; while it is not paid the page shows "Betaling
// wordt verwerkt…" and polls. ?status=failed is where that polling ends when
// no payment arrived: the form with the failed notice.

export type PublicPaymentView =
  'cancelled' | 'link_expired' | 'already_paid' | 'overpaid' | 'success' | 'form';
export type PublicPaymentFormNotice = 'failed' | 'processing' | null;

export interface PublicPaymentSearchParams {
  status?: string;
  redirect_status?: string;
  return?: string;
}

export interface PublicPaymentViewInput {
  booking: { booking_status: string; payment_status: string };
  payment: {
    amount: number | string;
    stripe_status: string;
    payment_provider?: string | null;
    external_status?: string | null;
  };
  outstandingBalance: number;
  searchParams: PublicPaymentSearchParams;
  pulledStatus: PaymentStatusResult | null;
}

const PAID_ROW_STATUSES = ['paid', 'succeeded'];
const PAID_BOOKING_STATUSES = ['paid', 'overpaid'];

function isStripeReturn(searchParams: PublicPaymentSearchParams): boolean {
  return searchParams.status === 'success' || searchParams.redirect_status === 'succeeded';
}

export function isProcessorReturn(searchParams: PublicPaymentSearchParams): boolean {
  return searchParams.return === '1' || isStripeReturn(searchParams);
}

function isFailedReturn(searchParams: PublicPaymentSearchParams): boolean {
  return searchParams.status === 'failed';
}

function isRowPaid(input: PublicPaymentViewInput): boolean {
  return PAID_ROW_STATUSES.includes(input.payment.stripe_status);
}

function isPulledPaid(pulledStatus: PaymentStatusResult | null): boolean {
  return pulledStatus?.kind === 'found' && pulledStatus.status.normalized === 'paid';
}

// "The customer just came back from a payment that is recorded as paid": the
// DB row (webhook already landed) or the pulled status, never the URL alone.
function hasJustPaid(input: PublicPaymentViewInput): boolean {
  if (!isProcessorReturn(input.searchParams)) {
    return false;
  }
  return isRowPaid(input) || isPulledPaid(input.pulledStatus);
}

function isAlreadyPaid(input: PublicPaymentViewInput, justPaid: boolean): boolean {
  if (justPaid) {
    return false;
  }
  return (
    PAID_BOOKING_STATUSES.includes(input.booking.payment_status) || input.outstandingBalance <= 0
  );
}

function isOverpaid(input: PublicPaymentViewInput): boolean {
  const paymentAmount = Number(input.payment.amount);
  return paymentAmount > input.outstandingBalance && input.outstandingBalance > 0;
}

// Card #646 / B11: an organizer payment link closed by an amendment (or cancel) is
// `expired` + `external_status = 'closed_by_rihlaah'` (B31). Links that merely timed out
// and ordinary checkout rows in `expired` keep their retry behaviour.
function isExpiredOrganizerLink(input: PublicPaymentViewInput): boolean {
  return (
    input.payment.payment_provider === 'link' &&
    input.payment.stripe_status === 'expired' &&
    input.payment.external_status === 'closed_by_rihlaah'
  );
}

export function resolvePublicPaymentView(input: PublicPaymentViewInput): PublicPaymentView {
  const justPaid = hasJustPaid(input);
  // A link closed by Rihlaah wins over "cancelled": the backend refuses in the same order.
  if (isExpiredOrganizerLink(input)) {
    return 'link_expired';
  }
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
  if (isFailedReturn(input.searchParams)) {
    return 'failed';
  }
  if (!isProcessorReturn(input.searchParams)) {
    return null;
  }
  const pulled = input.pulledStatus;
  if (!pulled) {
    return noticeFromRow(input);
  }
  if (pulled.kind === 'not_found') {
    return null;
  }
  if (pulled.kind === 'found' && pulled.status.normalized === 'failed' && !pulled.status.stale) {
    return 'failed';
  }
  return 'processing';
}

// No pull (Stripe rows, or a Mollie row that already left `initiated`): the
// stored row decides; Mollie's ?return=1 keeps its old "no notice" answer.
function noticeFromRow(input: PublicPaymentViewInput): PublicPaymentFormNotice {
  if (input.payment.stripe_status === 'failed') {
    return 'failed';
  }
  return isStripeReturn(input.searchParams) ? 'processing' : null;
}
