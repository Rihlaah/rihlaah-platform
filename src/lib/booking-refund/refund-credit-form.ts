import { fromCents, toCents } from '@/lib/booking-amendment/amendment-money-input';
import { euroInText } from '@/lib/booking-amendment/amendment-text';

import { DUTCH_REFUND_TEXT, type RefundText } from './refund-text';

import type { RefundCreditRequest } from './refund-credit-response';

/**
 * Card #648: the form of the "Terugbetalen" modal. Amounts are typed text (euros);
 * the three amounts must add up to exactly the credit of the booking.
 */

export interface RefundCreditForm {
  online: string;
  cash: string;
  retained: string;
}

export interface RefundCreditContext {
  credit: number;
  /** `refundable_online` of the booking detail; null = unknown (the server checks it). */
  maxOnline: number | null;
}

export const ONLINE_EXCEEDS_REFUNDABLE_TEXT = DUTCH_REFUND_TEXT.translate('messages.onlineExceeds');
export const INVALID_AMOUNT_TEXT = DUTCH_REFUND_TEXT.translate('problems.invalidAmount');

const AMOUNT_PATTERN = /^\d+([.,]\d{1,2})?$/;

export const EMPTY_REFUND_FORM: RefundCreditForm = { online: '', cash: '', retained: '' };

/** The typed amount in cents: empty = 0; null when it is not a valid euro amount. */
export function parseAmountCents(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === '') {
    return 0;
  }
  return AMOUNT_PATTERN.test(trimmed) ? toCents(Number(trimmed.replace(',', '.'))) : null;
}

interface Cents {
  online: number;
  cash: number;
  retained: number;
}

function formCents(form: RefundCreditForm): Cents | null {
  const online = parseAmountCents(form.online);
  const cash = parseAmountCents(form.cash);
  const retained = parseAmountCents(form.retained);
  return online === null || cash === null || retained === null ? null : { online, cash, retained };
}

function sumOf(cents: Cents): number {
  return cents.online + cents.cash + cents.retained;
}

/** What is still to divide (euros); null while an amount is invalid. */
export function amountLeftToSplit(form: RefundCreditForm, credit: number): number | null {
  const cents = formCents(form);
  return cents ? fromCents(toCents(credit) - sumOf(cents)) : null;
}

export function isFormUntouched(form: RefundCreditForm): boolean {
  return [form.online, form.cash, form.retained].every((value) => value.trim() === '');
}

/** Why the form cannot be confirmed (null = it can). Shown live, not before the first input. */
export function refundCreditProblem(
  form: RefundCreditForm,
  context: RefundCreditContext,
  text: RefundText = DUTCH_REFUND_TEXT,
): string | null {
  const cents = formCents(form);
  if (!cents) {
    return text.translate('problems.invalidAmount');
  }
  if (context.maxOnline !== null && cents.online > toCents(context.maxOnline)) {
    return text.translate('messages.onlineExceeds');
  }
  if (sumOf(cents) !== toCents(context.credit)) {
    return text.translate('problems.totalMustBe', { amount: euroInText(context.credit, text) });
  }
  return null;
}

/** The form can be confirmed: valid and nothing left to divide. */
export function canConfirmRefund(form: RefundCreditForm, context: RefundCreditContext): boolean {
  return context.credit > 0 && refundCreditProblem(form, context) === null;
}

export type RefundRequestBase = Pick<RefundCreditRequest, 'booking_id' | 'organization_id'>;

/** The `booking-refund-credit` body; null while the form is not confirmable. */
export function buildRefundCreditRequest(
  form: RefundCreditForm,
  base: RefundRequestBase,
  requestId: string,
): RefundCreditRequest | null {
  const cents = formCents(form);
  if (!cents) {
    return null;
  }
  return {
    ...base,
    online_amount: fromCents(cents.online),
    cash_amount: fromCents(cents.cash),
    retained_amount: fromCents(cents.retained),
    request_id: requestId,
  };
}

/** Pre-fill for "Opnieuw proberen": the failed amount online, capped at the credit. */
export function retryRefundForm(amount: number, credit: number): RefundCreditForm {
  const cents = Math.min(toCents(Math.abs(amount)), toCents(credit));
  const online = fromCents(cents);
  return {
    online: Number.isInteger(online) ? String(online) : online.toFixed(2),
    cash: '',
    retained: '',
  };
}
