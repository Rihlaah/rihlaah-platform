import { describe, expect, it } from 'vitest';

import { hasTripDeparted } from '@/lib/helpers/trip-departure';

// 2026-10-27 23:30 UTC is already 2026-10-28 in Amsterdam (UTC+1 in winter).
const LATE_EVENING_UTC = new Date('2026-10-27T23:30:00Z');

describe('hasTripDeparted (card #563, PLAT-034)', () => {
  it('is true for a trip that started yesterday', () => {
    expect(hasTripDeparted('2026-10-27', LATE_EVENING_UTC)).toBe(true);
  });

  it('is true for a trip that starts today', () => {
    expect(hasTripDeparted('2026-10-28', LATE_EVENING_UTC)).toBe(true);
  });

  it('is false for a trip that starts tomorrow', () => {
    expect(hasTripDeparted('2026-10-29', LATE_EVENING_UTC)).toBe(false);
  });

  it('uses the Amsterdam date, not the UTC one, at the day boundary', () => {
    // Still 2026-10-27 in UTC, but already the start day in Amsterdam.
    expect(hasTripDeparted('2026-10-28', LATE_EVENING_UTC)).toBe(true);
    expect(hasTripDeparted('2026-10-28', new Date('2026-10-27T22:59:00Z'))).toBe(false);
  });

  it('accepts a timestamp start date', () => {
    expect(hasTripDeparted('2026-10-28T00:00:00+00:00', LATE_EVENING_UTC)).toBe(true);
  });

  it('is false when the trip has no start date', () => {
    expect(hasTripDeparted(null, LATE_EVENING_UTC)).toBe(false);
    expect(hasTripDeparted(undefined, LATE_EVENING_UTC)).toBe(false);
  });
});
