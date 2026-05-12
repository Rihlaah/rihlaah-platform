'use server';

import { validateDiscountCode as validateDiscount } from '@/lib/services/discount/discount-validation-orchestrator';

export async function validateDiscountCode(
  ...args: [
    code: string,
    organizationId: string,
    tripId: string,
    totalAmount: number,
    paxCount: number,
  ]
) {
  const [code, organizationId, tripId, totalAmount, paxCount] = args;
  return validateDiscount({ code, organizationId, tripId, totalAmount, paxCount });
}
