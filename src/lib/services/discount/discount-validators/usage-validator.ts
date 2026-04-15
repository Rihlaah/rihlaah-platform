import type { ValidateDiscountResult } from '../discount-validation-orchestrator';
import type { DiscountCode } from '@/lib/types';

export function validateDiscountUsage(discount: DiscountCode): ValidateDiscountResult | null {
  if (discount.max_uses === null) {
    return null;
  }
  if (discount.used_count >= discount.max_uses) {
    return { success: false, message: 'Het limiet van deze code is bereikt.', discountAmount: 0 };
  }
  return null;
}
