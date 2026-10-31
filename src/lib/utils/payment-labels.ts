// The one Dutch label map for payment methods, payment statuses, organization
// statuses and support levels. Raw enum values must never reach the screen:
// unknown values fall back to a Dutch "Onbekend".

export const UNKNOWN_LABEL = 'Onbekend';

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: 'Contant',
  contant: 'Contant',
  bank_transfer: 'Overschrijving',
  ideal: 'iDEAL',
  card: 'Creditcard',
  creditcard: 'Creditcard',
  credit_card: 'Creditcard',
  bancontact: 'Bancontact',
  link: 'Betaallink',
  payment_link: 'Betaallink',
  online: 'Online',
  stripe: 'Stripe',
  mollie: 'Mollie',
  imported: 'Geïmporteerd',
  other: 'Overig',
};

const PAYMENT_STATUS_LABELS: Record<string, string> = {
  pending: 'In behandeling',
  initiated: 'Gestart',
  paid: 'Betaald',
  succeeded: 'Betaald',
  failed: 'Mislukt',
  expired: 'Verlopen',
  refund_pending: 'Terugbetaling aangevraagd',
  refunded: 'Terugbetaald',
  cancelled: 'Geannuleerd',
  canceled: 'Geannuleerd',
};

const ENTITY_STATUS_LABELS: Record<string, string> = {
  active: 'Actief',
  inactive: 'Inactief',
  pending: 'In afwachting',
  invited: 'Uitgenodigd',
  expired: 'Verlopen',
  cancelled: 'Geannuleerd',
  canceled: 'Geannuleerd',
  trial: 'Proefperiode',
};

const SUPPORT_LEVEL_LABELS: Record<string, string> = {
  none: 'Geen',
  email: 'E-mail',
  email_support: 'E-mail',
  priority: 'Prioriteit',
  priority_support: 'Prioriteit',
  phone: 'Telefonisch',
  phone_support: 'Telefonisch',
};

function lookupLabel(labels: Record<string, string>, value: string | null | undefined): string {
  const key = (value ?? '').toString().trim().toLowerCase();
  return labels[key] ?? UNKNOWN_LABEL;
}

export function paymentMethodLabel(value: string | null | undefined): string {
  return lookupLabel(PAYMENT_METHOD_LABELS, value);
}

export function paymentStatusLabel(value: string | null | undefined): string {
  return lookupLabel(PAYMENT_STATUS_LABELS, value);
}

export function entityStatusLabel(value: string | null | undefined): string {
  return lookupLabel(ENTITY_STATUS_LABELS, value);
}

export function supportLevelLabel(value: string | null | undefined): string {
  return lookupLabel(SUPPORT_LEVEL_LABELS, value);
}

// --- Booking detail: payment type column and booking-level payment status ---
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
  return PAYMENT_TYPE_LABELS[paymentType] ?? UNKNOWN_LABEL;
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
  return BOOKING_PAYMENT_STATUS_LABELS[status] ?? paymentStatusLabel(status);
}

const BOOKING_STATUS_LABELS: Record<string, string> = {
  pending: 'In behandeling',
  confirmed: 'Bevestigd',
  cancelled: 'Geannuleerd',
};

export function bookingStatusLabel(value: string | null | undefined): string {
  return lookupLabel(BOOKING_STATUS_LABELS, value);
}

/** Payment status of a booking row (no payment rows at hand, e.g. list views). */
export function bookingRowPaymentStatusLabel(value: string | null | undefined): string {
  const key = (value ?? '').toString().trim().toLowerCase();
  return BOOKING_PAYMENT_STATUS_LABELS[key] ?? paymentStatusLabel(key);
}
