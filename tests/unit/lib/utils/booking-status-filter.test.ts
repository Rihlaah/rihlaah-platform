import { describe, expect, it } from 'vitest';

import {
  BOOKING_STATUS_FILTER_OPTIONS,
  toBookingStatusQuery,
} from '@/lib/utils/booking-status-filter';

describe('booking status filter', () => {
  it('offers all statuses plus the Dutch booking statuses', () => {
    expect(BOOKING_STATUS_FILTER_OPTIONS).toEqual([
      { value: 'all', label: 'Alle statussen' },
      { value: 'pending', label: 'In behandeling' },
      { value: 'confirmed', label: 'Bevestigd' },
      { value: 'cancelled', label: 'Geannuleerd' },
    ]);
  });

  it('sends no status for "all" or unknown values', () => {
    expect(toBookingStatusQuery('all')).toBeUndefined();
    expect(toBookingStatusQuery('evil')).toBeUndefined();
    expect(toBookingStatusQuery('')).toBeUndefined();
  });

  it('passes a known status through', () => {
    expect(toBookingStatusQuery('pending')).toBe('pending');
    expect(toBookingStatusQuery('confirmed')).toBe('confirmed');
  });
});
