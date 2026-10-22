// Dutch labels for the payment type column and the booking-level payment status
// on the organiser booking detail page.

export interface BookingPaymentRow {
  payment_type: string;
  amount: number | string;
  stripe_status: string | null;
  external_refund_status?: string | null;
}

const PAYMENT_TYPE_LABELS: Record<string, string> = {
  deposit: 'Aanbetaling',
  remainder: 'Restbetaling',
  full: 'Volledig',
  refund: 'Terugbetaling',
};

const BOOKING_PAYMENT_STATUS_LABELS: Record<string, string> = {
  unpaid: 'Niet betaald',
  awaiting_payment: 'Niet betaald',
  deposit_paid: 'Aanbetaald',
  paid: 'Betaald',
  failed: 'Mislukt',
  partially_refunded: 'Deels terugbetaald',
  refunded: 'Terugbetaald',
};

const SETTLED_PAYMENT_STATUSES = ['paid', 'succeeded'];
const UNSETTLED_REFUND_STATUSES = ['failed', 'canceled'];

export function getPaymentTypeLabel(paymentType: string): string {
  return PAYMENT_TYPE_LABELS[paymentType] ?? paymentType;
}

function toAbsoluteAmount(amount: number | string): number {
  return Math.abs(parseFloat(amount.toString()) || 0);
}

function sumAmounts(rows: BookingPaymentRow[]): number {
  return rows.reduce((sum, row) => sum + toAbsoluteAmount(row.amount), 0);
}

function isSettledRefund(row: BookingPaymentRow): boolean {
  return (
    row.payment_type === 'refund' &&
    row.stripe_status !== 'failed' &&
    !UNSETTLED_REFUND_STATUSES.includes(row.external_refund_status ?? '')
  );
}

function isSettledPayment(row: BookingPaymentRow): boolean {
  return (
    row.payment_type !== 'refund' && SETTLED_PAYMENT_STATUSES.includes(row.stripe_status ?? '')
  );
}

function isFullyRefunded(payments: BookingPaymentRow[]): boolean {
  const refundedTotal = sumAmounts(payments.filter(isSettledRefund));
  const paidTotal = sumAmounts(payments.filter(isSettledPayment));
  return refundedTotal >= paidTotal;
}

export function getBookingPaymentStatusLabel(
  status: string,
  payments: BookingPaymentRow[],
): string {
  if (status === 'refunded' && payments.some(isSettledRefund) && !isFullyRefunded(payments)) {
    return BOOKING_PAYMENT_STATUS_LABELS.partially_refunded;
  }
  return BOOKING_PAYMENT_STATUS_LABELS[status] ?? status;
}
