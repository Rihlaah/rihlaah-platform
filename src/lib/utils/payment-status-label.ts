import { dutchText } from '@/lib/i18n/dutch-text';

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

/** The badge with the catalog key (namespace `bookings`) of its label, for a reader's language. */
export interface PaymentStatusBadgeKey {
  labelKey: string;
  tone: PaymentStatusTone;
}

interface ResolvedBadge extends PaymentStatusBadge, PaymentStatusBadgeKey {}

const dutch = dutchText('bookings.detail.badges');

function badge(slug: string, tone: PaymentStatusTone): ResolvedBadge {
  return { label: dutch(slug), labelKey: `detail.badges.${slug}`, tone };
}

const PAID = badge('paid', 'green');
const IN_PROGRESS = badge('inProgress', 'amber');
const FAILED = badge('failed', 'red');
const EXPIRED = badge('expired', 'gray');
const CLOSED = badge('closed', 'gray');
const CANCELED = badge('canceled', 'gray');
const REFUNDED = badge('refunded', 'green');
const REFUND_IN_PROGRESS = badge('refundInProgress', 'amber');
const REFUND_QUEUED = badge('refundQueued', 'amber');
const UNKNOWN = badge('unknown', 'gray');

const NORMALISED_STATUS_BADGES: Record<string, ResolvedBadge> = {
  paid: PAID,
  succeeded: PAID,
  initiated: IN_PROGRESS,
  pending: IN_PROGRESS,
  failed: FAILED,
  refunded: REFUNDED,
};

const FAILED_EXTERNAL_STATUS_BADGES: Record<string, ResolvedBadge> = {
  expired: EXPIRED,
  canceled: CANCELED,
};

function getRefundBadge(refundStatus: string | null | undefined): ResolvedBadge {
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

function resolveBadge(row: PaymentStatusSource): ResolvedBadge {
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

export function getPaymentStatusBadge(row: PaymentStatusSource): PaymentStatusBadge {
  const { label, tone } = resolveBadge(row);
  return { label, tone };
}

export function getPaymentStatusBadgeKey(row: PaymentStatusSource): PaymentStatusBadgeKey {
  const { labelKey, tone } = resolveBadge(row);
  return { labelKey, tone };
}

export function getTransactionId(row: PaymentStatusSource): string {
  const mollieId = row.payment_type === 'refund' ? row.external_refund_id : row.external_payment_id;
  return mollieId || row.stripe_payment_intent_id || '-';
}
