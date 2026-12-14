// Catalog keys (namespace `pilgrims`, under `detail.`) for the booking and payment statuses on the pilgrim
// detail page. Card #703: the Dutch words stay those of `payment-labels.ts`; a test compares them.

const STATUS_SLUGS: Record<string, string> = {
  paid: 'paid',
  succeeded: 'paid',
  deposit_paid: 'depositPaid',
  overpaid: 'overpaid',
  unpaid: 'unpaid',
  awaiting_payment: 'unpaid',
  pending: 'pending',
  requires_action: 'pending',
  initiated: 'initiated',
  queued: 'queued',
  failed: 'failed',
  expired: 'expired',
  refund_pending: 'refundPending',
  refunded: 'refunded',
  cancelled: 'cancelled',
  canceled: 'cancelled',
  confirmed: 'confirmed',
};

const UNKNOWN_KEY = 'detail.statuses.unknown';

export function detailStatusKey(value: string | null | undefined): string {
  const slug = STATUS_SLUGS[(value ?? '').toString().trim().toLowerCase()];
  return slug ? `detail.statuses.${slug}` : UNKNOWN_KEY;
}
