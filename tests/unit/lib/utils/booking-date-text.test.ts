import { afterEach, describe, expect, it } from 'vitest';

import { formatBookingDateNumeric, formatBookingDateRange } from '@/lib/utils/booking-date-text';

const ORIGINAL_TZ = process.env.TZ;
// A visitor west of UTC used to see the trip one day earlier: 'YYYY-MM-DD'
// is read as UTC midnight, which is still the day before in Los Angeles.
const PROCESS_TIME_ZONES = [
  'Europe/Amsterdam',
  'Asia/Riyadh',
  'America/Los_Angeles',
  'Pacific/Pago_Pago',
];

afterEach(() => {
  if (ORIGINAL_TZ === undefined) {
    delete process.env.TZ;
    return;
  }
  process.env.TZ = ORIGINAL_TZ;
});

describe.each(PROCESS_TIME_ZONES)(
  'trip dates in the browser zone %s (card #681, bug 7)',
  (zone) => {
    it('writes the date range on the days of the trip', () => {
      process.env.TZ = zone;
      expect(formatBookingDateRange('2026-12-05', '2026-12-19')).toBe(
        '5 december 2026 t/m 19 december 2026',
      );
    });

    it('writes a numeric trip date on its own day', () => {
      process.env.TZ = zone;
      expect(formatBookingDateNumeric('2026-12-05')).toBe('05-12-2026');
    });
  },
);

describe('a numeric trip date in Arabic (card #703)', () => {
  it('is one left-to-right run, so the year does not move to the front', () => {
    expect(formatBookingDateNumeric('2027-01-13', 'ar')).toBe('\u206613/01/2027\u2069');
    expect(formatBookingDateNumeric('2027-01-13', 'en')).toBe('13/01/2027');
  });
});

describe('trip date texts without a date', () => {
  it('shows nothing for an empty date', () => {
    expect(formatBookingDateNumeric(null)).toBe('');
    expect(formatBookingDateNumeric('')).toBe('');
  });
});
