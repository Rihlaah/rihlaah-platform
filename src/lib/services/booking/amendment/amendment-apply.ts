import { randomUUID } from 'node:crypto';

import { requestAppAccessRunSafely } from '@/lib/services/app-access/app-access-run';
import { fetchBookingBalance } from '@/lib/services/booking/booking-balance-service';

import { AmendmentApplyRefusalError } from './amendment-apply-errors';
import { creditChoiceMatchesCredit, NO_CREDIT_CHOICE } from './amendment-credit-choice';
import { callBookingAmend, readBookingAmendConfig } from './amendment-edge-client';
import { AmendmentDataError } from './amendment-errors';
import { createAmendmentLogins } from './amendment-logins';
import { toCents } from './amendment-money';
import { buildAmendmentPayload } from './amendment-payload';
import { buildAmendmentPreview, priceAmendmentForBooking } from './amendment-preview';
import { insertApplyingAmendment } from './amendment-record';

import type { AmendmentApplyRequest } from './amendment-apply-schema';
import type { BookingAmendResponse } from './amendment-edge-client';
import type { AmendmentPreview } from './amendment-preview';
import type { AmendmentCreditChoice } from './amendment-request.schema';
import type { AmendmentPricing } from './amendment-types';

const PRICE_TOLERANCE_CENTS = 1;
const HTTP_MULTIPLE_CHOICES = 300;

export interface ApplyAmendmentInput {
  bookingId: string;
  organizationId: string;
  /** Supabase auth user id of the organizer (actor and creator). */
  actorAuthUserId: string;
  request: AmendmentApplyRequest;
}

interface PricedAmendment {
  pricing: AmendmentPricing;
  preview: AmendmentPreview;
}

async function priceForApply(input: ApplyAmendmentInput): Promise<PricedAmendment> {
  const pricing = await priceAmendmentForBooking({
    bookingId: input.bookingId,
    organizationId: input.organizationId,
    request: input.request,
  });
  const balance = await fetchBookingBalance(input.bookingId);
  if (!balance) {
    throw new AmendmentDataError('booking_balance unavailable');
  }
  return { pricing, preview: buildAmendmentPreview(pricing, balance) };
}

function assertPriceIsCurrent(preview: AmendmentPreview, expectedTotal: number): void {
  if (Math.abs(toCents(preview.new_total) - toCents(expectedTotal)) > PRICE_TOLERANCE_CENTS) {
    throw new AmendmentApplyRefusalError('PRICE_CHANGED', { new_total: preview.new_total });
  }
}

function resolveCreditChoice(
  request: AmendmentApplyRequest,
  creditAfter: number,
): AmendmentCreditChoice {
  const choice = request.credit_choice ?? NO_CREDIT_CHOICE;
  const missingChoice = !request.credit_choice && toCents(creditAfter) > 0;
  if (missingChoice || !creditChoiceMatchesCredit(choice, creditAfter)) {
    throw new AmendmentApplyRefusalError('AMOUNTS_MUST_EQUAL_CREDIT', {
      credit: creditAfter,
    });
  }
  return choice;
}

function assertNoPricingErrors(preview: AmendmentPreview): void {
  if (preview.errors.length > 0) {
    throw new AmendmentApplyRefusalError('AMENDMENT_INVALID', { errors: preview.errors });
  }
}

/**
 * Card #644 step 1: price, check, create logins, write the audit row and hand the payload
 * to the backend (booking-amend). Returns the backend's status + JSON unchanged. Afterwards the
 * access rule runs for the booking: a new person may get a start mail (card #826).
 */
export async function applyAmendment(input: ApplyAmendmentInput): Promise<BookingAmendResponse> {
  readBookingAmendConfig();
  const { pricing, preview } = await priceForApply(input);
  assertNoPricingErrors(preview);
  assertPriceIsCurrent(preview, input.request.expected_total);
  const creditChoice = resolveCreditChoice(input.request, preview.credit_after);
  const authUserIds = await createAmendmentLogins(input.request, input.organizationId);
  const amendmentId = randomUUID();
  const payload = buildAmendmentPayload(pricing, {
    amendmentId,
    actorAuthUserId: input.actorAuthUserId,
    retainedAmount: creditChoice.retained_amount,
    authUserIds,
  });
  await insertApplyingAmendment({
    id: amendmentId,
    bookingId: input.bookingId,
    organizationId: input.organizationId,
    request: input.request,
    oldTotal: preview.old_total,
    newTotal: payload.amounts.total_amount,
    creditChoice,
    sendPaymentLink: input.request.send_payment_link ?? false,
    createdByAuthUserId: input.actorAuthUserId,
  });
  const response = await callBookingAmend({
    amendment: payload,
    credit_choice: creditChoice,
    send_payment_link: input.request.send_payment_link ?? false,
  });
  if (response.status < HTTP_MULTIPLE_CHOICES) {
    await requestAppAccessRunSafely({ bookingId: input.bookingId });
  }
  return response;
}
