import { bookingRowPaymentStatusLabel } from '@/lib/utils/payment-labels';

export const ALL_PAYMENT_STATUSES = 'all';

/** Booking-level payment statuses allowed by bookings_payment_status_check. */
const FILTERABLE_PAYMENT_STATUSES = [
  'unpaid',
  'deposit_paid',
  'paid',
  'overpaid',
  'failed',
  'refund_pending',
  'refunded',
] as const;

export const PAYMENT_STATUS_FILTER_OPTIONS = [
  { value: ALL_PAYMENT_STATUSES, label: 'Alle betaalstatussen' },
  ...FILTERABLE_PAYMENT_STATUSES.map((status) => ({
    value: status,
    label: bookingRowPaymentStatusLabel(status),
  })),
];

/** The payment_status to send to the list endpoint, or undefined for no filter. */
export function toPaymentStatusQuery(selected: string): string | undefined {
  const isKnownStatus = (FILTERABLE_PAYMENT_STATUSES as readonly string[]).includes(selected);
  return isKnownStatus ? selected : undefined;
}
