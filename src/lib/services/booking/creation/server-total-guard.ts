import { resolveBookingDiscount } from '@/lib/services/discount/booking-discount-resolver';

import { BookingRefusalError } from '../booking-errors';

import type { BookingPriceResult } from '../pricing';
import type { AppliedBookingDiscount } from '@/lib/services/discount/booking-discount-resolver';

// Card #297 (#437/#447/#478): the server decides the promo discount and the
// total of a public booking. The page sends the total it displayed
// (expected_total_cents); a different server total is refused as
// PRICE_CHANGED so the pilgrim confirms the new amount explicitly.

const CENTS_PER_EURO = 100;

export function toCents(amount: number): number {
  return Math.round(amount * CENTS_PER_EURO);
}

export function serverTotalCents(priced: BookingPriceResult, discountAmount: number): number {
  return Math.max(0, toCents(priced.totalAmount - discountAmount));
}

export function assertExpectedTotal(
  expectedTotalCents: number | null | undefined,
  totalCents: number,
): void {
  if (expectedTotalCents === null || expectedTotalCents === undefined) {
    return;
  }
  if (expectedTotalCents !== totalCents) {
    throw new BookingRefusalError('PRICE_CHANGED', { new_total_cents: totalCents });
  }
}

export interface DiscountForBookingInput {
  discountCodeId: string | null | undefined;
  organizationId: string;
  tripId: string;
  paxCount: number;
  priced: BookingPriceResult;
}

// A refused code answers the total WITHOUT the code, so the page can show
// "Het nieuwe totaal is € …" before the pilgrim confirms again.
export async function resolveDiscountOrRefuse(
  input: DiscountForBookingInput,
): Promise<AppliedBookingDiscount | null> {
  const resolution = await resolveBookingDiscount({
    discountCodeId: input.discountCodeId,
    organizationId: input.organizationId,
    tripId: input.tripId,
    totalAmount: input.priced.totalAmount,
    paxCount: input.paxCount,
  });
  if (resolution.status === 'refused') {
    throw new BookingRefusalError(resolution.refusal, {
      new_total_cents: serverTotalCents(input.priced, 0),
      discount_code: resolution.code,
    });
  }
  return resolution.status === 'applied' ? resolution.discount : null;
}
