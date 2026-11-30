import { toCents } from './amendment-money';

import type { AmendmentCreditChoice } from './amendment-request.schema';

/**
 * Checks a credit choice against the credit left after pricing (B19):
 * full: online + cash = credit, retained 0; partial: online + cash + retained = credit;
 * none: retained = credit; keep: all 0. Without credit every amount must be 0.
 */
export function creditChoiceMatchesCredit(
  choice: AmendmentCreditChoice,
  creditAfter: number,
): boolean {
  const credit = toCents(creditAfter);
  const online = toCents(choice.online_amount);
  const cash = toCents(choice.cash_amount);
  const retained = toCents(choice.retained_amount);
  if (credit <= 0 || choice.type === 'keep') {
    return online + cash + retained === 0;
  }
  if (choice.type === 'none') {
    return online + cash === 0 && retained === credit;
  }
  if (choice.type === 'full') {
    return retained === 0 && online + cash === credit;
  }
  return online + cash + retained === credit;
}

/** A booking without credit needs no choice: every amount 0, nothing to refund. */
export const NO_CREDIT_CHOICE: AmendmentCreditChoice = {
  type: 'keep',
  online_amount: 0,
  cash_amount: 0,
  retained_amount: 0,
};
