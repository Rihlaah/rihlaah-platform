import 'server-only';

import {
  type BookingContext,
  type BookingPricingParams,
  discountPaxCount,
  loadBookableContext,
  priceBookingSelections,
} from '@/lib/services/booking/booking-create-service';
import { BookingRpcError } from '@/lib/services/booking/booking-errors';
import { serverTotalCents, toCents } from '@/lib/services/booking/creation/server-total-guard';
import {
  type DiscountLanguage,
  validateDiscountCode,
} from '@/lib/services/discount/discount-validation-orchestrator';

import type { BookingPriceResult } from '@/lib/services/booking/pricing';
import type { SiteQuoteRequest } from '@/lib/validations/sites-v1.schema';
import type { siteQuoteResponseSchema } from '@/lib/validations/sites-v1-response.schema';
import type { z } from 'zod';

// Card #756: POST /trips/{slug}/quote prices with the very steps booking
// create runs (loadBookableContext + priceBookingSelections) and decides a
// discount code through fn_apply_discount_code, as the booking page's
// "Toepassen" does. `total_cents` is what POST /bookings must send back as
// expected_total_cents (with discount_code_id = discount.code_id).

type SiteQuote = z.input<typeof siteQuoteResponseSchema>;

export interface SiteQuoteInput {
  organizationId: string;
  tripId: string;
  request: SiteQuoteRequest;
  language: DiscountLanguage;
}

function pricingParamsOf(input: SiteQuoteInput): BookingPricingParams {
  return {
    trip_id: input.tripId,
    organization_id: input.organizationId,
    travelers: input.request.travelers,
    room_selection: input.request.room_selection,
    extras_selection: input.request.extras_selection,
    payment_provider: input.request.payment_provider,
  };
}

type DiscountOutcome =
  | { code_id: string; amount_cents: number; amount: number }
  | { refusal: 'DISCOUNT_INVALID' | 'DISCOUNT_EXPIRED' | 'DISCOUNT_EXHAUSTED'; message: string };

async function decideDiscount(
  input: SiteQuoteInput,
  params: BookingPricingParams,
  priced: BookingPriceResult,
): Promise<DiscountOutcome | null> {
  if (!input.request.discount_code) {
    return null;
  }
  const result = await validateDiscountCode(
    {
      code: input.request.discount_code,
      organizationId: input.organizationId,
      tripId: input.tripId,
      totalAmount: priced.totalAmount,
      paxCount: discountPaxCount(params),
    },
    input.language,
  );
  if (result.success && result.codeId) {
    const amount = result.discountAmount;
    return { code_id: result.codeId, amount_cents: toCents(amount), amount };
  }
  if (result.refusal) {
    return { refusal: result.refusal, message: result.message ?? '' };
  }
  throw new BookingRpcError('discount code validation failed');
}

function depositCents(context: BookingContext, totalCents: number, paymentMethod: string) {
  if (paymentMethod !== 'deposit' || !context.deposit.enabled) {
    return null;
  }
  return Math.round((totalCents * context.deposit.percentage) / 100);
}

function publicDiscount(discount: DiscountOutcome | null) {
  if (!discount || 'refusal' in discount) {
    return discount;
  }
  return { code_id: discount.code_id, amount_cents: discount.amount_cents };
}

export async function quoteSiteBooking(input: SiteQuoteInput): Promise<SiteQuote> {
  const params = pricingParamsOf(input);
  const context = await loadBookableContext(params);
  const checkPaymentMethod = Boolean(input.request.payment_provider);
  const { priced } = await priceBookingSelections(params, context, { checkPaymentMethod });
  const discount = await decideDiscount(input, params, priced);
  const promoAmount = discount && 'amount' in discount ? discount.amount : 0;
  const totalCents = serverTotalCents(priced, promoAmount);
  const subtotalCents = serverTotalCents(priced, 0);
  return {
    currency: 'EUR',
    rooms_cents: toCents(priced.roomsAmount),
    persons_cents: toCents(priced.personsAmount),
    persons_discount_cents: toCents(priced.personsDiscountAmount),
    extras_cents: toCents(priced.extrasAmount),
    subtotal_cents: subtotalCents,
    promo_discount_cents: subtotalCents - totalCents,
    total_cents: totalCents,
    deposit_cents: depositCents(context, totalCents, input.request.payment_method),
    discount: publicDiscount(discount),
  };
}
