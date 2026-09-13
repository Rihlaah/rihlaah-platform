import { sendAlert } from '@/lib/monitoring/alert';

import { calculateDiscountResult } from './discount-calculator';
import { fetchDiscountCode } from './discount-code-loader';
import { validateDiscountActive } from './discount-validators/active-validator';
import { validateMinimumAmount } from './discount-validators/amount-validator';
import { validateDiscountDate } from './discount-validators/date-validator';
import { validateDiscountTrip } from './discount-validators/trip-validator';
import { validateDiscountUsage } from './discount-validators/usage-validator';

export interface ValidateDiscountResult {
  success: boolean;
  message?: string;
  discountAmount: number;
  codeId?: string;
  codeType?: 'fixed' | 'percentage';
}

interface ValidateDiscountInput {
  code: string;
  organizationId: string;
  tripId: string;
  totalAmount: number;
  paxCount: number;
}

const INVALID_CODE_RESULT: ValidateDiscountResult = {
  success: false,
  message: 'Code ongeldig.',
  discountAmount: 0,
};

function formatDiscountMessage(amount: number): string {
  const formatted = new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
  }).format(amount);
  return `Korting toegepast: -${formatted}`;
}

export async function validateDiscountCode(
  input: ValidateDiscountInput,
): Promise<ValidateDiscountResult> {
  try {
    const normalizedCode = input.code.trim().toUpperCase();
    if (!normalizedCode) {
      return INVALID_CODE_RESULT;
    }

    const discount = await fetchDiscountCode(normalizedCode, input.organizationId);
    if (!discount) {
      return INVALID_CODE_RESULT;
    }

    const validationError =
      validateDiscountActive(discount) ??
      validateDiscountDate(discount) ??
      validateDiscountUsage(discount) ??
      validateMinimumAmount(discount, input.totalAmount) ??
      validateDiscountTrip(discount, input.tripId);

    if (validationError) {
      return validationError;
    }

    const discountAmount = calculateDiscountResult({
      discount,
      totalAmount: input.totalAmount,
      paxCount: input.paxCount,
    });

    return {
      success: true,
      message: formatDiscountMessage(discountAmount),
      discountAmount,
      codeId: discount.id,
      codeType: discount.discount_type,
    };
  } catch {
    void sendAlert({
      severity: 'P2',
      eventKey: 'actions.validate-discount-code.unhandled',
      title: 'Unhandled error validating a discount code',
      organizationId: input.organizationId,
      tripId: input.tripId,
    });
    return {
      success: false,
      message: 'Er is een fout opgetreden bij het valideren van de code.',
      discountAmount: 0,
    };
  }
}
