import { discountFromSnapshot } from './discount-snapshot';

import type { PricingContext } from './amendment-context';
import type { AmendmentDiscount, AmendmentIssue, AmendmentPricing } from './amendment-types';
import type { DiscountCodeDecision } from '@/lib/services/discount/apply-discount-code-rpc';

export interface DiscountStep {
  discount: AmendmentDiscount;
  warnings: AmendmentIssue[];
}

function hasDiscount(context: PricingContext): boolean {
  const { booking } = context;
  return Boolean(booking.discountSnapshot || booking.discountCode || booking.discountAmount > 0);
}

function keepDiscount(context: PricingContext, gross: number, pax: number): DiscountStep {
  const base = {
    action: 'keep' as const,
    code: context.booking.discountCode,
    oldAmount: context.booking.discountAmount,
    pending: false,
  };
  if (context.tripChanged && hasDiscount(context) && !context.discountAppliesToTargetTrip) {
    return { discount: { ...base, amount: 0 }, warnings: [{ code: 'DISCOUNT_REMOVED_NEW_TRIP' }] };
  }
  const amount = discountFromSnapshot(context.booking.discountSnapshot, gross, pax);
  return { discount: { ...base, amount }, warnings: [] };
}

/**
 * Step 4: `keep` recomputes the booking-time rule from the snapshot (no
 * validity checks); `remove` is 0; `apply`/`replace` stay pending until the
 * preview has asked fn_apply_discount_code (settleDiscountDecision).
 */
export function priceDiscount(context: PricingContext, gross: number, pax: number): DiscountStep {
  const { action, code } = context.request.discount;
  if (action === 'keep') {
    return keepDiscount(context, gross, pax);
  }
  const discount: AmendmentDiscount = {
    action,
    code: action === 'remove' ? null : (code ?? null),
    oldAmount: context.booking.discountAmount,
    amount: 0,
    pending: action !== 'remove',
  };
  return { discount, warnings: [] };
}

/** Folds the fn_apply_discount_code answer into a pricing with a pending code. */
export function settleDiscountDecision(
  pricing: AmendmentPricing,
  decision: DiscountCodeDecision,
): AmendmentPricing {
  if (!pricing.discount.pending) {
    return pricing;
  }
  if (decision.status === 'refused') {
    return {
      ...pricing,
      discount: { ...pricing.discount, amount: 0, pending: false },
      errors: [...pricing.errors, { code: decision.refusal }],
    };
  }
  return {
    ...pricing,
    discount: {
      ...pricing.discount,
      code: decision.discount.code,
      amount: decision.discount.amount,
      pending: false,
    },
  };
}
