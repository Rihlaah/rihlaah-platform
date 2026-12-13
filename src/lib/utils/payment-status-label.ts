// Dutch status badge and transaction id for a row of the organiser booking
// detail "Betalingen" table. Mollie keeps failed/expired/canceled attempts as
// booking_payments rows, so the badge must tell them apart from paid rows.

export interface PaymentStatusSource {
  payment_type: string | null;
  stripe_status: string | null;
  external_status?: string | null;
  external_refund_status?: string | null;
  external_payment_id?: string | null;
  external_refund_id?: string | null;
  stripe_payment_intent_id: string | null;
}

export type PaymentStatusTone = 'green' | 'amber' | 'red' | 'gray';

export interface PaymentStatusBadge {
  label: string;
  tone: PaymentStatusTone;
}

const PAID: PaymentStatusBadge = { label: 'Betaald', tone: 'green' };
const IN_PROGRESS: PaymentStatusBadge = { label: 'In behandeling', tone: 'amber' };
const FAILED: PaymentStatusBadge = { label: 'Mislukt', tone: 'red' };
const EXPIRED: PaymentStatusBadge = { label: 'Verlopen', tone: 'gray' };
const CLOSED: PaymentStatusBadge = { label: 'Gesloten', tone: 'gray' };
const CANCELED: PaymentStatusBadge = { label: 'Geannuleerd', tone: 'gray' };
const REFUNDED: PaymentStatusBadge = { label: 'Terugbetaald', tone: 'green' };
const REFUND_IN_PROGRESS: PaymentStatusBadge = { label: 'Terugbetaling', tone: 'amber' };
const REFUND_QUEUED: PaymentStatusBadge = { label: 'Wacht op saldo bij Mollie', tone: 'amber' };
const UNKNOWN: PaymentStatusBadge = { label: '-', tone: 'gray' };

const NORMALISED_STATUS_BADGES: Record<string, PaymentStatusBadge> = {
  paid: PAID,
  succeeded: PAID,
  initiated: IN_PROGRESS,
  pending: IN_PROGRESS,
  failed: FAILED,
  refunded: REFUNDED,
};

const FAILED_EXTERNAL_STATUS_BADGES: Record<string, PaymentStatusBadge> = {
  expired: EXPIRED,
  canceled: CANCELED,
};

function getRefundBadge(refundStatus: string | null | undefined): PaymentStatusBadge {
  if (!refundStatus || refundStatus === 'refunded') {
    return REFUNDED;
  }
  if (refundStatus === 'failed') {
    return FAILED;
  }
  if (refundStatus === 'canceled') {
    return CANCELED;
  }
  return REFUND_IN_PROGRESS;
}

export function getPaymentStatusBadge(row: PaymentStatusSource): PaymentStatusBadge {
  if (row.payment_type === 'refund') {
    if (row.stripe_status === 'queued') {
      return REFUND_QUEUED;
    }
    return getRefundBadge(row.external_refund_status);
  }
  if (row.stripe_status === 'expired') {
    return row.external_status === 'closed_by_rihlaah' ? CLOSED : EXPIRED;
  }
  const normalisedBadge = NORMALISED_STATUS_BADGES[row.stripe_status ?? ''];
  if (normalisedBadge === FAILED) {
    return FAILED_EXTERNAL_STATUS_BADGES[row.external_status ?? ''] ?? FAILED;
  }
  return normalisedBadge ?? UNKNOWN;
}

export function getTransactionId(row: PaymentStatusSource): string {
  const mollieId = row.payment_type === 'refund' ? row.external_refund_id : row.external_payment_id;
  return mollieId || row.stripe_payment_intent_id || '-';
}
