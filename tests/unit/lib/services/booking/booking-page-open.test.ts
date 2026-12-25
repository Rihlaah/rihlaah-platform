import { describe, expect, it } from 'vitest';

import { isBookingPageOpen } from '@/lib/services/booking/booking-page-open';

// 2026-10-27 23:30 UTC is already 2026-10-28 in Amsterdam (UTC+1 in winter).
const NOW = new Date('2026-10-27T23:30:00Z');
const OPEN_SETTINGS = { enable_booking_url: true, trip_is_bookable: true };
const TOMORROW = '2026-10-29';
const UMRAH_TOMORROW = { start_date: TOMORROW, type: 'umrah' };

describe('isBookingPageOpen (card #563, PLAT-034)', () => {
  it('is open for a bookable trip that departs tomorrow', () => {
    expect(isBookingPageOpen(OPEN_SETTINGS, UMRAH_TOMORROW, NOW)).toBe(true);
  });

  it.each([
    ['departed yesterday', '2026-10-27'],
    ['departs today', '2026-10-28'],
  ])('is closed for a trip that %s, whatever the switches say', (_label, startDate) => {
    expect(isBookingPageOpen(OPEN_SETTINGS, { start_date: startDate }, NOW)).toBe(false);
  });

  it.each([
    ['no settings row', null],
    ['booking URL off', { ...OPEN_SETTINGS, enable_booking_url: false }],
    ['trip not bookable', { ...OPEN_SETTINGS, trip_is_bookable: false }],
  ])('is closed with %s', (_label, settings) => {
    expect(isBookingPageOpen(settings, UMRAH_TOMORROW, NOW)).toBe(false);
  });

  it('is closed for a Hajj trip, whatever the switches say (card #766)', () => {
    const hajj = { start_date: TOMORROW, type: 'hajj' };

    expect(isBookingPageOpen(OPEN_SETTINGS, hajj, NOW)).toBe(false);
  });

  it('is closed without a trip', () => {
    expect(isBookingPageOpen(OPEN_SETTINGS, null, NOW)).toBe(false);
  });
});
