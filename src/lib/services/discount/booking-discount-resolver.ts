import { fetchDiscountCodeById } from './discount-code-loader';
import {
  type DiscountEvaluationInput,
  type DiscountRefusalCode,
  evaluateDiscountCode,
} from './discount-validation-orchestrator';

// Card #297 (#437/#447): the server decides the promo discount of a public
// booking from the stored code alone; a client-sent amount is never read.

export interface BookingDiscountInput extends DiscountEvaluationInput {
  discountCodeId: string | null | undefined;
  organizationId: string;
}

export interface AppliedBookingDiscount {
  codeId: string;
  code: string;
  amount: number;
}

export type BookingDiscountResolution =
  | { status: 'none' }
  | { status: 'applied'; discount: AppliedBookingDiscount }
  | { status: 'refused'; refusal: DiscountRefusalCode; code: string | null };

export async function resolveBookingDiscount(
  input: BookingDiscountInput,
): Promise<BookingDiscountResolution> {
  if (!input.discountCodeId) {
    return { status: 'none' };
  }
  const stored = await fetchDiscountCodeById(input.discountCodeId, input.organizationId);
  if (!stored) {
    return { status: 'refused', refusal: 'DISCOUNT_INVALID', code: null };
  }
  const result = evaluateDiscountCode(stored, input);
  if (!result.success) {
    return { status: 'refused', refusal: result.refusal ?? 'DISCOUNT_INVALID', code: stored.code };
  }
  return {
    status: 'applied',
    discount: { codeId: stored.id, code: stored.code, amount: result.discountAmount },
  };
}
