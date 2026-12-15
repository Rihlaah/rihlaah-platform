import { isolateSignedAmount } from '@/lib/i18n/bidi';
import { dutchText } from '@/lib/i18n/dutch-text';
import { formatCurrency } from '@/lib/i18n/format';
import { type EnabledLocale } from '@/lib/i18n/locale-registry';
import { sendAlert } from '@/lib/monitoring/alert';

import { applyDiscountCodeRpc, type DiscountCodeDecision } from './apply-discount-code-rpc';

import type { Translate } from '@/lib/i18n/translate';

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

// Card #703: the answer is written in the language of the request. `translate`
// reads the whole catalog (keys such as "public.booking.discount.applied");
// without a language the answer is Dutch (plain callers, custom templates).
export interface DiscountLanguage {
  locale: EnabledLocale;
  translate: Translate;
}

const DUTCH_LANGUAGE: DiscountLanguage = { locale: 'nl', translate: dutchText() };

function refusedResult(
  refusal: DiscountRefusalCode,
  { translate }: DiscountLanguage,
): ValidateDiscountResult {
  return {
    success: false,
    message: translate(`bookings.apiErrors.${refusal}`),
    discountAmount: 0,
    refusal,
  };
}

function toValidateResult(
  decision: DiscountCodeDecision,
  language: DiscountLanguage,
): ValidateDiscountResult {
  if (decision.status === 'refused') {
    return refusedResult(decision.refusal, language);
  }
  return {
    success: true,
    message: language.translate('public.booking.discount.applied', {
      amount: isolateSignedAmount(
        '-',
        formatCurrency(decision.discount.amount, language.locale),
        language.locale,
      ),
    }),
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
  language: DiscountLanguage,
): Promise<ValidateDiscountResult> {
  const decision = await applyDiscountCodeRpc({
    organizationId: input.organizationId,
    tripId: input.tripId,
    code,
    subtotalAmount: input.totalAmount,
    paxCount: input.paxCount,
  });
  return toValidateResult(decision, language);
}

// The booking page's "Toepassen" decides through fn_apply_discount_code, the
// same database function booking create runs (card #297, contract §C.3).
export async function validateDiscountCode(
  input: ValidateDiscountInput,
  language: DiscountLanguage = DUTCH_LANGUAGE,
): Promise<ValidateDiscountResult> {
  const code = input.code.trim();
  if (!code) {
    return refusedResult('DISCOUNT_INVALID', language);
  }
  try {
    return await decideTrimmedCode(input, code, language);
  } catch (error) {
    console.error('[discount] validating a code failed', error);
    alertUnhandledValidation(input);
    return {
      success: false,
      message: language.translate('public.booking.discount.validationFailed'),
      discountAmount: 0,
    };
  }
}
