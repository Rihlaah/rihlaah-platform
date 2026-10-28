import { beforeAll, describe, expect, it } from 'vitest';

import {
  buildPendingBookingCookieValue,
  parsePendingBookingCookie,
} from '@/lib/services/booking/pending-booking-cookie';

const CREATED_AT = 1_800_000_000_000;
const ONE_HOUR_MS = 3_600_000;
const TWO_DAYS_MS = 172_800_000;
const REFERENCE = { bookingId: 'bk-1', tripId: 'trip-1', createdAt: CREATED_AT };

beforeAll(() => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || 'test-secret';
});

describe('pending booking cookie (card #452)', () => {
  it('round-trips a signed reference', () => {
    const value = buildPendingBookingCookieValue(REFERENCE);
    expect(parsePendingBookingCookie(value, CREATED_AT + ONE_HOUR_MS)).toEqual(REFERENCE);
  });

  it('refuses a cookie that names another booking', () => {
    const value = buildPendingBookingCookieValue(REFERENCE).replace('bk-1', 'bk-2');
    expect(parsePendingBookingCookie(value, CREATED_AT)).toBeNull();
  });

  it('refuses a cookie older than 24 hours', () => {
    const value = buildPendingBookingCookieValue(REFERENCE);
    expect(parsePendingBookingCookie(value, CREATED_AT + TWO_DAYS_MS)).toBeNull();
  });

  it('refuses a missing or malformed cookie', () => {
    expect(parsePendingBookingCookie(undefined)).toBeNull();
    expect(parsePendingBookingCookie('bk-1.trip-1')).toBeNull();
  });
});
