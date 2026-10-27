import type { ValidateDiscountResult } from '../discount-validation-orchestrator';
import type { DiscountCode } from '@/lib/types';

export function validateMinimumAmount(
  discount: DiscountCode,
  totalAmount: number,
): ValidateDiscountResult | null {
  if (discount.min_booking_amount === null) {
    return null;
  }
  if (totalAmount >= discount.min_booking_amount) {
    return null;
  }

  const formatted = new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
  }).format(discount.min_booking_amount);

  return {
    success: false,
    message: `Minimale besteding van ${formatted} vereist.`,
    discountAmount: 0,
    refusal: 'DISCOUNT_INVALID',
  };
}
