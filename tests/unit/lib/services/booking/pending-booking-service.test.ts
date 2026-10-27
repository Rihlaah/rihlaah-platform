import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

let storedBooking: Record<string, unknown> | null = null;
const cancelUnpaidPendingBookingMock = vi.fn();

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: storedBooking }) }),
      }),
    }),
  }),
}));
vi.mock('@/lib/services/booking/open-booking-guard', () => ({
  cancelUnpaidPendingBooking: cancelUnpaidPendingBookingMock,
}));

const { buildPendingBookingCookieValue } =
  await import('@/lib/services/booking/pending-booking-cookie');
const { discardPendingBooking, findPendingBookingNotice } =
  await import('@/lib/services/booking/pending-booking-service');

const PENDING_ONLINE_BOOKING = {
  id: 'bk-1',
  trip_id: 'trip-1',
  organization_id: 'org-1',
  created_at: '2026-10-27T10:00:00Z',
  booking_status: 'pending',
  payment_status: 'unpaid',
  payment_method: 'deposit',
  payment_provider: 'online',
};

function cookieFor(tripId = 'trip-1'): string {
  return buildPendingBookingCookieValue({ bookingId: 'bk-1', tripId, createdAt: Date.now() });
}

beforeAll(() => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || 'test-secret';
});

beforeEach(() => {
  storedBooking = { ...PENDING_ONLINE_BOOKING };
  cancelUnpaidPendingBookingMock.mockReset().mockResolvedValue(true);
});

describe('findPendingBookingNotice (card #452)', () => {
  it('names the unpaid online booking of this device for the same trip', async () => {
    const notice = await findPendingBookingNotice(cookieFor(), 'trip-1');
    expect(notice).toEqual({ bookingId: 'bk-1', paymentMethod: 'deposit' });
  });

  it('shows nothing on another trip page', async () => {
    expect(await findPendingBookingNotice(cookieFor(), 'trip-2')).toBeNull();
  });

  it('shows nothing for a cash booking', async () => {
    storedBooking = { ...PENDING_ONLINE_BOOKING, payment_provider: 'cash' };
    expect(await findPendingBookingNotice(cookieFor(), 'trip-1')).toBeNull();
  });

  it('shows nothing once the booking is paid', async () => {
    storedBooking = { ...PENDING_ONLINE_BOOKING, payment_status: 'deposit_paid' };
    expect(await findPendingBookingNotice(cookieFor(), 'trip-1')).toBeNull();
  });

  it('shows nothing without a valid cookie', async () => {
    expect(await findPendingBookingNotice('forged.cookie.value.sig', 'trip-1')).toBeNull();
  });
});

describe('discardPendingBooking (card #452)', () => {
  it('cancels the pending unpaid booking of the cookie', async () => {
    expect(await discardPendingBooking(cookieFor())).toBe('cancelled');
    expect(cancelUnpaidPendingBookingMock).toHaveBeenCalledWith({
      organizationId: 'org-1',
      bookingId: 'bk-1',
      createdAt: '2026-10-27T10:00:00Z',
    });
  });

  it('refuses when a payment of the booking is in progress', async () => {
    cancelUnpaidPendingBookingMock.mockResolvedValue(false);
    expect(await discardPendingBooking(cookieFor())).toBe('payment_in_progress');
  });

  it('does nothing when the booking is no longer pending', async () => {
    storedBooking = { ...PENDING_ONLINE_BOOKING, booking_status: 'cancelled' };
    expect(await discardPendingBooking(cookieFor())).toBe('nothing_to_cancel');
    expect(cancelUnpaidPendingBookingMock).not.toHaveBeenCalled();
  });
});
