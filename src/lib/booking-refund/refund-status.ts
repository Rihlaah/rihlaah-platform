import { dutchText } from '@/lib/i18n/dutch-text';

import { REFUND_STATUSES, type RefundPaymentRow, type RefundStatus } from './refund-types';

export type RefundTone = 'green' | 'amber' | 'red';

const dutch = dutchText('bookings.refund');

export interface RefundStatusInfo {
  label: string;
  /** Key in `bookings.refund` for the label. */
  labelKey: string;
  tone: RefundTone;
  /** A failed refund can be retried from the booking page. */
  canRetry: boolean;
}

const DONE: RefundStatusInfo = {
  label: dutch('status.done'),
  labelKey: 'status.done',
  tone: 'green',
  canRetry: false,
};
const IN_PROGRESS: RefundStatusInfo = {
  label: dutch('status.inProgress'),
  labelKey: 'status.inProgress',
  tone: 'amber',
  canRetry: false,
};
const WAITING: RefundStatusInfo = {
  label: dutch('status.waiting'),
  labelKey: 'status.waiting',
  tone: 'amber',
  canRetry: false,
};
const FAILED: RefundStatusInfo = {
  label: dutch('status.failed'),
  labelKey: 'status.failed',
  tone: 'red',
  canRetry: true,
};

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
  stripe: 'method.stripe',
  mollie: 'method.mollie',
};

/** Key in `bookings.refund` for the method of a refund row: cash, Stripe, Mollie or plain online. */
export function refundMethodKey(row: RefundPaymentRow): string {
  const provider = (row.payment_provider ?? '').toLowerCase();
  const processor = (row.payment_processor ?? '').toLowerCase();
  if (provider === 'cash' || provider === 'contant') {
    return 'method.cash';
  }
  return ONLINE_PROCESSORS[provider] ?? ONLINE_PROCESSORS[processor] ?? 'method.online';
}

/** "Contant" or "Online (Stripe|Mollie)" for a refund row. */
export function refundMethodLabel(row: RefundPaymentRow): string {
  return dutch(refundMethodKey(row));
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
