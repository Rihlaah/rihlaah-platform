'use server';

import { validateDiscountCode as validateDiscount } from '@/lib/services/discount/discount-validation-orchestrator';

export async function validateDiscountCode(
  code: string,
  organisatieId: string,
  tripId: string,
  totalAmount: number,
  paxCount: number,
) {
  return validateDiscount({ code, organisatieId, tripId, totalAmount, paxCount });
}
