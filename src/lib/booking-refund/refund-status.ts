import { REFUND_STATUSES, type RefundPaymentRow, type RefundStatus } from './refund-types';

export type RefundTone = 'green' | 'amber' | 'red';

export interface RefundStatusInfo {
  label: string;
  tone: RefundTone;
  /** A failed refund can be retried from the booking page. */
  canRetry: boolean;
}

const DONE: RefundStatusInfo = { label: 'Terugbetaald', tone: 'green', canRetry: false };
const IN_PROGRESS: RefundStatusInfo = { label: 'In behandeling', tone: 'amber', canRetry: false };
const WAITING: RefundStatusInfo = {
  label: 'Wacht op saldo bij Mollie',
  tone: 'amber',
  canRetry: false,
};
const FAILED: RefundStatusInfo = { label: 'Mislukt', tone: 'red', canRetry: true };

const STATUS_INFO: Record<RefundStatus, RefundStatusInfo> = {
  succeeded: DONE,
  paid: DONE,
  initiated: IN_PROGRESS,
  pending: IN_PROGRESS,
  requires_action: IN_PROGRESS,
  queued: WAITING,
  failed: FAILED,
  canceled: FAILED,
};

export function isRefundStatus(status: string | null | undefined): status is RefundStatus {
  return (REFUND_STATUSES as readonly string[]).includes(status ?? '');
}

/** Label, colour and retry flag of a refund row; null for a status we do not know. */
export function refundStatusInfo(status: string | null | undefined): RefundStatusInfo | null {
  return isRefundStatus(status) ? STATUS_INFO[status] : null;
}

const ONLINE_PROCESSORS: Record<string, string> = {
  stripe: 'Online (Stripe)',
  mollie: 'Online (Mollie)',
};

/** "Contant" or "Online (Stripe|Mollie)" for a refund row. */
export function refundMethodLabel(row: RefundPaymentRow): string {
  const provider = (row.payment_provider ?? '').toLowerCase();
  const processor = (row.payment_processor ?? '').toLowerCase();
  if (provider === 'cash' || provider === 'contant') {
    return 'Contant';
  }
  return ONLINE_PROCESSORS[provider] ?? ONLINE_PROCESSORS[processor] ?? 'Online';
}

export function isRefundRow(row: RefundPaymentRow): boolean {
  return row.payment_type === 'refund';
}

/** Refund rows, newest first. */
export function refundRowsOf(payments: RefundPaymentRow[]): RefundPaymentRow[] {
  return payments
    .filter(isRefundRow)
    .sort((left, right) => right.created_at.localeCompare(left.created_at));
}

const SETTLED = new Set(['paid', 'succeeded']);

/** Original payments that received money (the ones a refund can come out of). */
export function settledPaymentsOf(payments: RefundPaymentRow[]): RefundPaymentRow[] {
  return payments.filter((row) => !isRefundRow(row) && SETTLED.has(row.stripe_status ?? ''));
}
