import type { ValidateDiscountResult } from '../discount-validation-orchestrator';
import type { DiscountCode } from '@/lib/types';

export function validateDiscountUsage(discount: DiscountCode): ValidateDiscountResult | null {
  if (discount.max_uses === null) {
    return null;
  }
  if (discount.used_count >= discount.max_uses) {
    return {
      success: false,
      message: 'Deze kortingscode is niet meer beschikbaar.',
      discountAmount: 0,
      refusal: 'DISCOUNT_EXHAUSTED',
    };
  }
  return null;
}
