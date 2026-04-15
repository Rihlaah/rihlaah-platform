import type { DiscountCode } from '@/lib/types';

interface DiscountCalculationInput {
  discount: DiscountCode;
  totalAmount: number;
  paxCount: number;
}

function calculateRawDiscount({
  discount,
  totalAmount,
  paxCount,
}: DiscountCalculationInput): number {
  if (discount.discount_type === 'fixed') {
    return discount.discount_scope === 'total' ? discount.value : discount.value * paxCount;
  }
  return totalAmount * (discount.value / 100);
}

export function calculateDiscountResult({
  discount,
  totalAmount,
  paxCount,
}: DiscountCalculationInput): number {
  const raw = calculateRawDiscount({ discount, totalAmount, paxCount });
  const capped = Math.min(raw, totalAmount);
  return Math.round(capped * 100) / 100;
}
