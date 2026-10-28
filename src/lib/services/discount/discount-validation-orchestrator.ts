import { API_ERROR_CODES } from '@/lib/helpers/api-error';
import { sendAlert } from '@/lib/monitoring/alert';

import { applyDiscountCodeRpc, type DiscountCodeDecision } from './apply-discount-code-rpc';

// Card #297 (#447): the stable refusal code next to the form message, so the
// booking create route can answer it (DISCOUNT_* in API_ERROR_CODES).
export type DiscountRefusalCode = 'DISCOUNT_INVALID' | 'DISCOUNT_EXPIRED' | 'DISCOUNT_EXHAUSTED';

export interface ValidateDiscountResult {
  success: boolean;
  message?: string;
  discountAmount: number;
  codeId?: string;
  refusal?: DiscountRefusalCode;
}

interface ValidateDiscountInput {
  code: string;
  organizationId: string;
  tripId: string;
  totalAmount: number;
  paxCount: number;
}

const VALIDATION_FAILED_MESSAGE = 'Er is een fout opgetreden bij het valideren van de code.';

function formatDiscountMessage(amount: number): string {
  const formatted = new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
  }).format(amount);
  return `Korting toegepast: -${formatted}`;
}

function refusedResult(refusal: DiscountRefusalCode): ValidateDiscountResult {
  return { success: false, message: API_ERROR_CODES[refusal].message, discountAmount: 0, refusal };
}

function toValidateResult(decision: DiscountCodeDecision): ValidateDiscountResult {
  if (decision.status === 'refused') {
    return refusedResult(decision.refusal);
  }
  return {
    success: true,
    message: formatDiscountMessage(decision.discount.amount),
    discountAmount: decision.discount.amount,
    codeId: decision.discount.codeId,
  };
}

function alertUnhandledValidation(input: ValidateDiscountInput): void {
  void sendAlert({
    severity: 'P2',
    eventKey: 'actions.validate-discount-code.unhandled',
    title: 'Unhandled error validating a discount code',
    organizationId: input.organizationId,
    tripId: input.tripId,
  });
}

async function decideTrimmedCode(
  input: ValidateDiscountInput,
  code: string,
): Promise<ValidateDiscountResult> {
  const decision = await applyDiscountCodeRpc({
    organizationId: input.organizationId,
    tripId: input.tripId,
    code,
    subtotalAmount: input.totalAmount,
    paxCount: input.paxCount,
  });
  return toValidateResult(decision);
}

// The booking page's "Toepassen" decides through fn_apply_discount_code, the
// same database function booking create runs (card #297, contract §C.3).
export async function validateDiscountCode(
  input: ValidateDiscountInput,
): Promise<ValidateDiscountResult> {
  const code = input.code.trim();
  if (!code) {
    return refusedResult('DISCOUNT_INVALID');
  }
  try {
    return await decideTrimmedCode(input, code);
  } catch (error) {
    console.error('[discount] validating a code failed', error);
    alertUnhandledValidation(input);
    return { success: false, message: VALIDATION_FAILED_MESSAGE, discountAmount: 0 };
  }
}
