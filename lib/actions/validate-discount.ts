// Shim for backward compatibility -- will be removed in Phase 2
'use server';

import { validateDiscountCode as validateDiscount } from '@/lib/services/discount/discount-validation-orchestrator';

export async function validateDiscountCode(
  ...args: [
    code: string,
    organisatieId: string,
    tripId: string,
    totalAmount: number,
    paxCount: number,
  ]
) {
  const [code, organisatieId, tripId, totalAmount, paxCount] = args;
  return validateDiscount({ code, organisatieId, tripId, totalAmount, paxCount });
}
