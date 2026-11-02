import { bookingResultPathFor } from '@/lib/utils/booking-domain-utils';

import type { PaymentStatusResult } from './payment-status-client';

// What /booking/return does with the backend payment-status answer (card
// #309). The processor sends the customer back here for both success and
// cancel, so the URL itself proves nothing: only the pulled status decides.

export interface ReturnTargets {
  successUrl: string;
  cancelUrl: string;
}

export type ReturnDecision =
  | { kind: 'redirect'; target: string }
  | { kind: 'processing'; targets: ReturnTargets }
  | { kind: 'not_found' };

export interface ReturnDecisionInput {
  result: PaymentStatusResult;
  bookingId: string;
  host: string | null;
  orgSlug: string | null | undefined;
  // Proof for the result pages (card #396): they show a booking only to a
  // caller that names one of its payments.
  paymentId?: string;
}

export function buildReturnTargets(input: Omit<ReturnDecisionInput, 'result'>): ReturnTargets {
  const paymentQuery = input.paymentId ? `&payment_id=${encodeURIComponent(input.paymentId)}` : '';
  const query = `?booking_id=${encodeURIComponent(input.bookingId)}${paymentQuery}`;
  const location = { host: input.host, orgSlug: input.orgSlug };
  return {
    successUrl: `${bookingResultPathFor({ ...location, page: 'success' })}${query}`,
    cancelUrl: `${bookingResultPathFor({ ...location, page: 'cancel' })}${query}`,
  };
}

export function resolveReturnDecision(input: ReturnDecisionInput): ReturnDecision {
  const { result } = input;
  if (result.kind === 'not_found') {
    return { kind: 'not_found' };
  }
  // A payment of another booking must not steer this booking's result page.
  if (result.kind === 'found' && result.status.booking_id !== input.bookingId) {
    return { kind: 'not_found' };
  }

  const targets = buildReturnTargets(input);
  if (result.kind === 'unavailable') {
    return { kind: 'processing', targets };
  }
  // A stale answer is the DB value: a recorded `paid` still counts, anything
  // else waits for the processor instead of sending the customer to retry.
  if (result.status.normalized === 'paid') {
    return { kind: 'redirect', target: targets.successUrl };
  }
  if (result.status.normalized === 'failed' && !result.status.stale) {
    return { kind: 'redirect', target: targets.cancelUrl };
  }
  return { kind: 'processing', targets };
}

export interface ReturnPollerTargets {
  paidUrl: string;
  failedUrl: string;
  fallbackUrl: string;
}

// Where the /booking/return poller sends the customer. Only a failed or expired
// payment goes to the retry page. A payment still open when polling ends (bank
// transfer, or the customer left Mollie unpaid) stays on the processing view
// with the "Bekijk de status van uw boeking" link (UC-PLAT-135), so there is
// deliberately no exhaustedUrl.
export function returnPollerTargets(targets: ReturnTargets): ReturnPollerTargets {
  return {
    paidUrl: targets.successUrl,
    failedUrl: targets.cancelUrl,
    fallbackUrl: targets.successUrl,
  };
}
