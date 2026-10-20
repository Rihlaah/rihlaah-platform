export const ALL_BOOKING_STATUSES = 'all';

export const BOOKING_STATUS_FILTER_OPTIONS = [
  { value: ALL_BOOKING_STATUSES, label: 'Alle statussen' },
  { value: 'pending', label: 'In behandeling' },
  { value: 'confirmed', label: 'Bevestigd' },
  { value: 'cancelled', label: 'Geannuleerd' },
];

/** The booking_status to send to the list endpoint, or undefined for no filter. */
export function toBookingStatusQuery(selected: string): string | undefined {
  const isKnownStatus = BOOKING_STATUS_FILTER_OPTIONS.some(
    (option) => option.value === selected && option.value !== ALL_BOOKING_STATUSES,
  );
  return isKnownStatus ? selected : undefined;
}
