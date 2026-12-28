import { dutchText } from '@/lib/i18n/dutch-text';
import { bookingRowPaymentStatusKey } from '@/lib/utils/booking-label-keys';

import type { Translate } from '@/lib/i18n/translate';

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

/** The payment status filter options in the language of `translate` (namespace bookings). */
export function paymentStatusFilterOptions(translate: Translate) {
  return [
    { value: ALL_PAYMENT_STATUSES, label: translate('filters.allPaymentStatuses') },
    ...FILTERABLE_PAYMENT_STATUSES.map((status) => ({
      value: status,
      label: translate(bookingRowPaymentStatusKey(status)),
    })),
  ];
}

export const PAYMENT_STATUS_FILTER_OPTIONS = paymentStatusFilterOptions(dutchText('bookings'));

/** The payment_status to send to the list endpoint, or undefined for no filter. */
export function toPaymentStatusQuery(selected: string): string | undefined {
  const isKnownStatus = (FILTERABLE_PAYMENT_STATUSES as readonly string[]).includes(selected);
  return isKnownStatus ? selected : undefined;
}
