import type { ValidateDiscountResult } from '../discount-validation-orchestrator';
import type { DiscountCode } from '@/lib/types';

function toDateString(date: Date | string): string {
  const parsed = typeof date === 'string' ? new Date(date) : date;
  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const day = String(parsed.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function validateDiscountDate(discount: DiscountCode): ValidateDiscountResult | null {
  const todayString = toDateString(new Date());

  if (discount.starts_at && todayString < toDateString(discount.starts_at)) {
    return {
      success: false,
      message: 'Code is nog niet geldig.',
      discountAmount: 0,
      refusal: 'DISCOUNT_INVALID',
    };
  }

  if (discount.expires_at && todayString > toDateString(discount.expires_at)) {
    return {
      success: false,
      message: 'Code is verlopen.',
      discountAmount: 0,
      refusal: 'DISCOUNT_EXPIRED',
    };
  }

  return null;
}
