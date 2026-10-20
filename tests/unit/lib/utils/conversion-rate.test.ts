import { describe, expect, it } from 'vitest';

import { isPublicPageBooking, percentageOfViews } from '@/lib/utils/conversion-rate';

const FOUR_BOOKINGS = 4;
const TWO_VIEWS = 2;
const FOUR_VIEWS = 4;
const ONE_BOOKING = 1;
const THREE_BOOKINGS = 3;
const QUARTER = 25;
const TWO_HUNDRED = 200;

describe('percentageOfViews', () => {
  it('returns the share of views', () => {
    expect(percentageOfViews(ONE_BOOKING, FOUR_VIEWS)).toBe(QUARTER);
  });

  it('is 0 when there are no views', () => {
    expect(percentageOfViews(THREE_BOOKINGS, 0)).toBe(0);
  });

  it('is not capped: a booking without a tracked view shows as it is', () => {
    expect(percentageOfViews(FOUR_BOOKINGS, TWO_VIEWS)).toBe(TWO_HUNDRED);
  });
});

describe('isPublicPageBooking', () => {
  const selfService = { created_by_admin_auth_user_id: null, payment_provider: 'ideal' };

  it('counts a booking the pilgrim made on the public booking page', () => {
    expect(isPublicPageBooking(selfService)).toBe(true);
  });

  it('counts a self-service cash booking', () => {
    expect(isPublicPageBooking({ ...selfService, payment_provider: 'cash' })).toBe(true);
  });

  it('excludes a booking the organizer made in the dashboard', () => {
    expect(isPublicPageBooking({ ...selfService, created_by_admin_auth_user_id: 'admin-1' })).toBe(
      false,
    );
  });

  it('excludes a booking imported from a CSV file', () => {
    expect(isPublicPageBooking({ ...selfService, payment_provider: 'imported' })).toBe(false);
  });
});
