import { type AppliedDiscountCode, applyDiscountCodeRpc } from './apply-discount-code-rpc';
import { fetchDiscountCodeById } from './discount-code-loader';

import type { DiscountRefusalCode } from './discount-validation-orchestrator';

// Card #297 (#437/#447): the server decides the promo discount of a public
// booking from the stored code alone; a client-sent amount is never read.
// The page sends the id of the code it applied; the server looks up that
// code's text and decides it through fn_apply_discount_code, the same
// function rpc_create_booking_with_pilgrims runs on p_discount_code.

export interface BookingDiscountInput {
  discountCodeId: string | null | undefined;
  organizationId: string;
  tripId: string;
  totalAmount: number;
  paxCount: number;
}

export type AppliedBookingDiscount = AppliedDiscountCode;

export type BookingDiscountResolution =
  | { status: 'none' }
  | { status: 'applied'; discount: AppliedBookingDiscount }
  | { status: 'refused'; refusal: DiscountRefusalCode; code: string | null };

async function decideStoredCode(
  input: BookingDiscountInput,
  storedCode: string,
): Promise<BookingDiscountResolution> {
  const decision = await applyDiscountCodeRpc({
    organizationId: input.organizationId,
    tripId: input.tripId,
    code: storedCode,
    subtotalAmount: input.totalAmount,
    paxCount: input.paxCount,
  });
  if (decision.status === 'refused') {
    return { status: 'refused', refusal: decision.refusal, code: storedCode };
  }
  return decision;
}

export async function resolveBookingDiscount(
  input: BookingDiscountInput,
): Promise<BookingDiscountResolution> {
  if (!input.discountCodeId) {
    return { status: 'none' };
  }
  const stored = await fetchDiscountCodeById(input.discountCodeId, input.organizationId);
  if (!stored) {
    return { status: 'refused', refusal: 'DISCOUNT_INVALID', code: null };
  }
  return decideStoredCode(input, stored.code);
}
