/**
 * Card #648: the payment rows of organizer-booking-detail as the refund UI reads
 * them. Refund rows (`payment_type = 'refund'`) carry a negative amount and one of
 * the refund statuses below in `stripe_status`.
 */

export const REFUND_STATUSES = [
  'succeeded',
  'paid',
  'initiated',
  'pending',
  'requires_action',
  'queued',
  'failed',
  'canceled',
] as const;

export type RefundStatus = (typeof REFUND_STATUSES)[number];

export interface RefundPaymentRow {
  id: string;
  payment_type: string;
  amount: number | string;
  payment_provider?: string | null;
  payment_processor?: string | null;
  stripe_status: string | null;
  created_at: string;
  /** Per original payment: what was already refunded from it (euros, positive). */
  refunded_amount?: number | string | null;
}
