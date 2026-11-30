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
    rpc.mockImplementation(async (name: string) =>
      name === 'rpc_booking_completion_view'
        ? { data: { is_partial: false, booking_pilgrim_ids: [] }, error: null }
        : { data: null, error: { message: 'QUANTITY_SUM_MISMATCH' } },
    );

    await expect(saveBookingExtrasAssignments(PAYLOAD)).rejects.toMatchObject({
      code: 'QUANTITY_SUM_MISMATCH',
    });
    await expect(saveBookingExtrasAssignments(PAYLOAD)).rejects.toBeInstanceOf(BookingRefusalError);
  });
});

describe('saveBookingExtrasAssignments with a partial token (card #647)', () => {
  const OPEN_TOKEN = { data: { booking_id: 'b1', expires_at: null, used_at: null }, error: null };
  const CURRENT = [
    {
      extra_code: 'diner',
      extra_name: 'Diner',
      booked_quantity: 3,
      assigned_quantity: 2,
      assignments: [
        { booking_pilgrim_id: 'old-1', quantity: 1 },
        { booking_pilgrim_id: 'old-2', quantity: 1 },
      ],
    },
  ];

  function answerPartial() {
    maybeSingle.mockResolvedValue(OPEN_TOKEN);
    rpc.mockImplementation(async (name: string) => {
      if (name === 'rpc_booking_completion_view') {
        return { data: { is_partial: true, booking_pilgrim_ids: ['p1'] }, error: null };
      }
      return { data: name === 'get_booking_extras_assignment' ? CURRENT : [], error: null };
    });
  }

  beforeEach(() => {
    rpc.mockReset();
    maybeSingle.mockReset();
  });

  it('keeps the other persons assignments untouched', async () => {
    answerPartial();

    await saveBookingExtrasAssignments(PAYLOAD);

    expect(rpc).toHaveBeenCalledWith('set_booking_pilgrim_extra_assignment', {
      p_booking_id: 'b1',
      p_extra_code: 'diner',
      p_assignments: [
        { booking_pilgrim_id: 'old-1', quantity: 1 },
        { booking_pilgrim_id: 'old-2', quantity: 1 },
        { booking_pilgrim_id: 'p1', quantity: 2 },
      ],
      p_completion_token: 'tok',
    });
  });

  it('refuses to hand out extras to a person outside the token', async () => {
    answerPartial();

    await expect(
      saveBookingExtrasAssignments({
        token: 'tok',
        extras: [
          { extra_code: 'diner', assignments: [{ booking_pilgrim_id: 'old-1', quantity: 1 }] },
        ],
      }),
    ).rejects.toThrow();
    expect(rpc.mock.calls.map(([name]) => name)).not.toContain(
      'set_booking_pilgrim_extra_assignment',
    );
  });
});
