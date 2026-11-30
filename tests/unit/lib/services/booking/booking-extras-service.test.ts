import { beforeEach, describe, expect, it, vi } from 'vitest';

import { BookingRefusalError, BookingTokenError } from '@/lib/services/booking/booking-errors';
import { saveBookingExtrasAssignments } from '@/lib/services/booking/booking-extras-service';

const rpc = vi.fn();
const maybeSingle = vi.fn();

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    rpc,
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle }) }) }),
  }),
}));

const PAYLOAD = {
  token: 'tok',
  extras: [{ extra_code: 'diner', assignments: [{ booking_pilgrim_id: 'p1', quantity: 2 }] }],
};

describe('saveBookingExtrasAssignments', () => {
  beforeEach(() => {
    rpc.mockReset();
    maybeSingle.mockReset();
  });

  it('calls the RPC with the completion token for an open token', async () => {
    maybeSingle.mockResolvedValue({
      data: { booking_id: 'b1', expires_at: null, used_at: null },
      error: null,
    });
    rpc.mockResolvedValue({ data: [], error: null });

    await saveBookingExtrasAssignments(PAYLOAD);

    expect(rpc).toHaveBeenCalledWith('set_booking_pilgrim_extra_assignment', {
      p_booking_id: 'b1',
      p_extra_code: 'diner',
      p_assignments: PAYLOAD.extras[0].assignments,
      p_completion_token: 'tok',
    });
  });

  it('rejects used and unknown tokens before touching the RPC', async () => {
    maybeSingle.mockResolvedValue({
      data: { booking_id: 'b1', expires_at: null, used_at: '2026-11-01' },
      error: null,
    });
    await expect(saveBookingExtrasAssignments(PAYLOAD)).rejects.toBeInstanceOf(BookingTokenError);

    maybeSingle.mockResolvedValue({ data: null, error: null });
    await expect(saveBookingExtrasAssignments(PAYLOAD)).rejects.toBeInstanceOf(BookingTokenError);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('turns a backend code into a coded refusal', async () => {
    maybeSingle.mockResolvedValue({
      data: { booking_id: 'b1', expires_at: null, used_at: null },
      error: null,
    });
    rpc.mockResolvedValue({ data: null, error: { message: 'QUANTITY_SUM_MISMATCH' } });

    await expect(saveBookingExtrasAssignments(PAYLOAD)).rejects.toMatchObject({
      code: 'QUANTITY_SUM_MISMATCH',
    });
    await expect(saveBookingExtrasAssignments(PAYLOAD)).rejects.toBeInstanceOf(BookingRefusalError);
  });
});
