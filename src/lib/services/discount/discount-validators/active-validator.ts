import type { ValidateDiscountResult } from '../discount-validation-orchestrator';
import type { DiscountCode } from '@/lib/types';

const INACTIVE_RESULT: ValidateDiscountResult = {
  success: false,
  message: 'Deze kortingscode is niet meer actief.',
  discountAmount: 0,
  refusal: 'DISCOUNT_INVALID',
};

export function validateDiscountActive(discount: DiscountCode): ValidateDiscountResult | null {
  if (discount.is_active === false) {
    return INACTIVE_RESULT;
  }
  return null;
}
