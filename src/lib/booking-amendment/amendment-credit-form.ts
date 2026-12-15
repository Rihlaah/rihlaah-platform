import { formatEuroInput, fromCents, parseEuroInput, toCents } from './amendment-money-input';
import { type AmendmentText, DUTCH_AMENDMENT_TEXT, euroInText } from './amendment-text';

import type { CreditForm, CreditType } from './amendment-wizard-state';
import type { AmendmentCreditChoice } from '@/lib/services/booking/amendment/amendment-request.schema';

/**
 * Card #646 §8 + DECISIONS B19: the credit choice the organizer makes when
 * the change leaves a credit. full: online + cash = credit; partial: online +
 * cash + retained (wijzigingskosten) = credit; none: everything retained;
 * keep: nothing moves (status overpaid).
 */

export interface CreditContext {
  credit: number;
  /** booking detail `refundable_online`; null = unknown (the server checks it). */
  maxOnline: number | null;
}

export const ONLINE_EXCEEDS_REFUNDABLE_TEXT = DUTCH_AMENDMENT_TEXT.translate(
  'messages.onlineExceedsRefundable',
);

const NO_CHOICE: AmendmentCreditChoice = {
  type: 'keep',
  online_amount: 0,
  cash_amount: 0,
  retained_amount: 0,
};

/** Default split for "Volledig": as much online as allowed, the rest cash. */
export function defaultCreditForm(type: CreditType, context: CreditContext): CreditForm {
  if (type !== 'full') {
    return { type, online: '', cash: '' };
  }
  const onlineCents = Math.min(
    toCents(context.credit),
    toCents(context.maxOnline ?? context.credit),
  );
  const online = fromCents(Math.max(onlineCents, 0));
  return {
    type,
    online: formatEuroInput(online),
    cash: formatEuroInput(fromCents(toCents(context.credit) - toCents(online))),
  };
}

function typedAmounts(form: CreditForm): { online: number; cash: number } | null {
  const online = parseEuroInput(form.online);
  const cash = parseEuroInput(form.cash);
  return online === null || cash === null ? null : { online, cash };
}

/** The part of the credit kept as wijzigingskosten ("Deels": credit − online − cash). */
export function retainedAmount(form: CreditForm, credit: number): number {
  if (form.type === 'none') {
    return credit;
  }
  const amounts = typedAmounts(form);
  if (form.type !== 'partial' || !amounts) {
    return 0;
  }
  return fromCents(toCents(credit) - toCents(amounts.online) - toCents(amounts.cash));
}

/** The `credit_choice` of the apply request; null while the amounts are invalid. */
export function buildCreditChoice(form: CreditForm, credit: number): AmendmentCreditChoice | null {
  if (credit <= 0 || form.type === 'keep') {
    return NO_CHOICE;
  }
  if (form.type === 'none') {
    return { type: 'none', online_amount: 0, cash_amount: 0, retained_amount: credit };
  }
  const amounts = typedAmounts(form);
  if (!amounts) {
    return null;
  }
  return {
    type: form.type,
    online_amount: amounts.online,
    cash_amount: amounts.cash,
    retained_amount: form.type === 'partial' ? retainedAmount(form, credit) : 0,
  };
}

function splitProblem(
  form: CreditForm,
  context: CreditContext,
  text: AmendmentText,
): string | null {
  const { translate } = text;
  const amounts = typedAmounts(form);
  if (!amounts) {
    return translate('problems.invalidAmounts');
  }
  if (context.maxOnline !== null && toCents(amounts.online) > toCents(context.maxOnline)) {
    return translate('messages.onlineExceedsRefundable');
  }
  const refundCents = toCents(amounts.online) + toCents(amounts.cash);
  if (form.type === 'full' && refundCents !== toCents(context.credit)) {
    return translate('problems.totalMustBe', { amount: euroInText(context.credit, text) });
  }
  if (form.type === 'partial' && refundCents > toCents(context.credit)) {
    return translate('problems.refundTooHigh', { amount: euroInText(context.credit, text) });
  }
  return null;
}

/** Why the chosen credit split cannot be confirmed, or null when it can. */
export function creditChoiceProblem(
  form: CreditForm,
  context: CreditContext,
  text: AmendmentText = DUTCH_AMENDMENT_TEXT,
): string | null {
  if (context.credit <= 0 || form.type === 'none' || form.type === 'keep') {
    return null;
  }
  return splitProblem(form, context, text);
}
