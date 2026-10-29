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

export function validatePartialRefund(refundAmount: string, totalPaid: number): string | null {
  const amount = parseFloat(refundAmount);
  if (isNaN(amount) || amount <= 0) {
    return 'Voer een geldig bedrag in voor gedeeltelijke terugbetaling';
  }
  if (amount > totalPaid) {
    return `Het terugbetalingsbedrag mag niet hoger zijn dan het betaalde bedrag (€${totalPaid.toFixed(2)})`;
  }
  return null;
}

export function getAvailableRefundActions(totalPaid: number): RefundAction[] {
  return totalPaid > 0 ? ['full_refund', 'partial_refund', 'no_refund'] : ['no_refund'];
}

export function resolveRefundAction(chosenAction: RefundAction, totalPaid: number): RefundAction {
  return getAvailableRefundActions(totalPaid).includes(chosenAction) ? chosenAction : 'no_refund';
}
