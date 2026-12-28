import { dutchText } from '@/lib/i18n/dutch-text';
import { parseBookingBalance } from '@/lib/utils/booking-balance-summary';

import type { Translate } from '@/lib/i18n/translate';

export interface PaymentRecord {
  stripe_status: string;
  payment_type: string;
  amount: number | string;
  stripe_payment_intent_id?: string;
  payment_processor?: string | null;
  external_payment_id?: string | null;
  external_refund_status?: string | null;
  [key: string]: unknown;
}

export type RefundAction = 'full_refund' | 'partial_refund' | 'no_refund';

export type OnlineProcessor = 'stripe' | 'mollie';

/**
 * What can still be refunded: booking_balance.net_paid (refunds already
 * subtracted), or the paid rows when the backend sends no balance yet.
 */
export function resolveTotalPaid(balance: unknown, payments: PaymentRecord[]): number {
  const parsedBalance = parseBookingBalance(balance);
  return parsedBalance ? Math.max(0, parsedBalance.net_paid) : calculateTotalPaid(payments);
}

// Fallback for a backend without booking_balance; resolveTotalPaid is the entry point.
export function calculateTotalPaid(payments: PaymentRecord[]): number {
  return payments
    .filter((pm) => pm.stripe_status === 'paid' && pm.payment_type !== 'refund')
    .reduce((sum, pm) => sum + Number(pm.amount || 0), 0);
}

export function onlineProcessorOf(pm: PaymentRecord): OnlineProcessor | null {
  if (pm.payment_processor === 'mollie' && pm.external_payment_id) {
    return 'mollie';
  }
  if (pm.payment_processor === 'stripe' && pm.stripe_payment_intent_id) {
    return 'stripe';
  }
  // Legacy rows predate the payment_processor column.
  if (pm.stripe_payment_intent_id?.startsWith('pi_')) {
    return 'stripe';
  }
  return null;
}

export function hasOnlinePayments(payments: PaymentRecord[]): boolean {
  return payments.some((pm) => onlineProcessorOf(pm) !== null);
}

export function calculateRefundAmount(
  action: RefundAction,
  totalPaid: number,
  partialAmount: string,
): number {
  if (action === 'full_refund') {
    return totalPaid;
  }
  if (action === 'partial_refund') {
    return parseFloat(partialAmount);
  }
  return 0;
}

/** The refusal text is Dutch unless a translator (namespace bookings.cancel) is given. */
export function validatePartialRefund(
  refundAmount: string,
  totalPaid: number,
  translate: Translate = dutchText('bookings.cancel'),
): string | null {
  const amount = parseFloat(refundAmount);
  if (isNaN(amount) || amount <= 0) {
    return translate('invalidPartialAmount');
  }
  if (amount > totalPaid) {
    return translate('partialTooHigh', { amount: `€${totalPaid.toFixed(2)}` });
  }
  return null;
}

export function getAvailableRefundActions(totalPaid: number): RefundAction[] {
  return totalPaid > 0 ? ['full_refund', 'partial_refund', 'no_refund'] : ['no_refund'];
}

export function resolveRefundAction(chosenAction: RefundAction, totalPaid: number): RefundAction {
  return getAvailableRefundActions(totalPaid).includes(chosenAction) ? chosenAction : 'no_refund';
}
