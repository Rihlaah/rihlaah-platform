import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpcMock = vi.fn();
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => ({ rpc: rpcMock }) }));

const { fetchBookingBalance } = await import('@/lib/services/booking/booking-balance-service');

const ROW = {
  total_amount: 900,
  received: 900,
  refunded: 100,
  refund_pending: 0,
  net_paid: 800,
  balance: 100,
};

beforeEach(() => rpcMock.mockReset());

describe('fetchBookingBalance', () => {
  it('calls public.booking_balance with the booking id and returns the row', async () => {
    rpcMock.mockResolvedValue({ data: [ROW], error: null });

    expect(await fetchBookingBalance('booking-1')).toEqual(ROW);
    expect(rpcMock).toHaveBeenCalledWith('booking_balance', { p_booking_id: 'booking-1' });
  });

  it('returns null when the function fails or returns no row', async () => {
    rpcMock.mockResolvedValueOnce({ data: null, error: { message: 'boom' } });
    expect(await fetchBookingBalance('booking-1')).toBeNull();

    rpcMock.mockResolvedValueOnce({ data: [], error: null });
    expect(await fetchBookingBalance('booking-1')).toBeNull();
  });
});
