import { describe, expect, it } from 'vitest';

import { summarizeConfirmedBookings } from '@/lib/utils/trip-booking-stats';

const TWO_BOOKINGS_REVENUE = 2000;
const THREE_PILGRIMS = 3;

const pilgrims = (count: number) => Array.from({ length: count }, () => ({}));

const bookings = [
  { booking_status: 'confirmed', total_amount: 1000, booking_pilgrims: pilgrims(1) },
  { booking_status: 'confirmed', total_amount: '1000', booking_pilgrims: pilgrims(1) },
  { booking_status: 'pending', total_amount: 1000, booking_pilgrims: pilgrims(1) },
  { booking_status: 'cancelled', total_amount: 500, booking_pilgrims: pilgrims(2) },
];

describe('summarizeConfirmedBookings', () => {
  it('counts only confirmed bookings, like the pilgrim header', () => {
    const summary = summarizeConfirmedBookings(bookings);
    expect(summary.totalBookings).toBe(2);
    expect(summary.totalPilgrims).toBe(2);
    expect(summary.totalRevenue).toBe(TWO_BOOKINGS_REVENUE);
    expect(summary.countedBookings).toHaveLength(2);
  });

  it('falls back to pilgrims_count when booking_pilgrims is not loaded', () => {
    const summary = summarizeConfirmedBookings([
      { booking_status: 'confirmed', total_amount: 10, pilgrims_count: 3 },
    ]);
    expect(summary.totalPilgrims).toBe(THREE_PILGRIMS);
  });

  it('is empty for no bookings', () => {
    expect(summarizeConfirmedBookings([])).toEqual({
      totalBookings: 0,
      totalPilgrims: 0,
      totalRevenue: 0,
      countedBookings: [],
    });
  });
});
