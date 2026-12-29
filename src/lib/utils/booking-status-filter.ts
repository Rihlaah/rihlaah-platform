import { dutchText } from '@/lib/i18n/dutch-text';
import { bookingStatusKey } from '@/lib/utils/booking-label-keys';

import type { Translate } from '@/lib/i18n/translate';

export const ALL_BOOKING_STATUSES = 'all';

const FILTERABLE_BOOKING_STATUSES = ['pending', 'confirmed', 'cancelled'] as const;

/** The status filter options in the language of `translate` (namespace bookings). */
export function bookingStatusFilterOptions(translate: Translate) {
  return [
    { value: ALL_BOOKING_STATUSES, label: translate('filters.allBookingStatuses') },
    ...FILTERABLE_BOOKING_STATUSES.map((status) => ({
      value: status,
      label: translate(bookingStatusKey(status)),
    })),
  ];
}

export const BOOKING_STATUS_FILTER_OPTIONS = bookingStatusFilterOptions(dutchText('bookings'));

/** The booking_status to send to the list endpoint, or undefined for no filter. */
export function toBookingStatusQuery(selected: string): string | undefined {
  const isKnownStatus = BOOKING_STATUS_FILTER_OPTIONS.some(
    (option) => option.value === selected && option.value !== ALL_BOOKING_STATUSES,
  );
  return isKnownStatus ? selected : undefined;
}
