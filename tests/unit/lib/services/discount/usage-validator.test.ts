import { describe, expect, it } from 'vitest';

import { validateDiscountUsage } from '@/lib/services/discount/discount-validators/usage-validator';

import type { DiscountCode } from '@/lib/types';

function codeWithUsage(maxUses: number | null, usedCount: number): DiscountCode {
  return { max_uses: maxUses, used_count: usedCount } as DiscountCode;
}

describe('validateDiscountUsage', () => {
  it('accepts a code without a usage limit', () => {
    expect(validateDiscountUsage(codeWithUsage(null, 0))).toBeNull();
  });

  it('accepts a code below its limit', () => {
    expect(validateDiscountUsage(codeWithUsage(2, 1))).toBeNull();
  });

  it('refuses a code at its limit with the unavailable message', () => {
    expect(validateDiscountUsage(codeWithUsage(1, 1))).toEqual({
      success: false,
      message: 'Deze kortingscode is niet meer beschikbaar.',
      discountAmount: 0,
      refusal: 'DISCOUNT_EXHAUSTED',
    });
  });
});
