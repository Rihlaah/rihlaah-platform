import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  BookingRpcError,
  BookingTokenError,
  BookingValidationError,
} from '@/lib/services/booking/booking-errors';
import {
  assertPersonsWithinScope,
  fetchCompletionTokenScope,
} from '@/lib/services/booking/completion-token-scope';

const rpc = vi.fn();

vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => ({ rpc }) }));

describe('fetchCompletionTokenScope (rpc_booking_completion_view)', () => {
  beforeEach(() => rpc.mockReset());

  it('returns the persons of a partial token', async () => {
    rpc.mockResolvedValue({
      data: { booking_id: 'b1', is_partial: true, booking_pilgrim_ids: ['bp-1'] },
      error: null,
    });

    await expect(fetchCompletionTokenScope('tok')).resolves.toEqual({
      isPartial: true,
      bookingPilgrimIds: ['bp-1'],
    });
    expect(rpc).toHaveBeenCalledWith('rpc_booking_completion_view', { p_token: 'tok' });
  });

  it('treats a full token as all persons', async () => {
    rpc.mockResolvedValue({
      data: { booking_id: 'b1', is_partial: false, booking_pilgrim_ids: ['a', 'b'] },
      error: null,
    });

    await expect(fetchCompletionTokenScope('tok')).resolves.toEqual({
      isPartial: false,
      bookingPilgrimIds: [],
    });
  });

  it.each([
    ['PostgREST', { code: 'PGRST202', message: 'Could not find the function public.x' }],
    ['Postgres', { code: '42883', message: 'function does not exist' }],
  ])('falls back to all persons when the RPC does not exist (%s)', async (_label, error) => {
    rpc.mockResolvedValue({ data: null, error });

    await expect(fetchCompletionTokenScope('tok')).resolves.toEqual({
      isPartial: false,
      bookingPilgrimIds: [],
    });
  });

  it('turns COMPLETION_TOKEN_INVALID into a token error', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'COMPLETION_TOKEN_INVALID' } });

    await expect(fetchCompletionTokenScope('tok')).rejects.toBeInstanceOf(BookingTokenError);
  });

  it('does not hide other failures behind the fallback', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'boom' } });

    await expect(fetchCompletionTokenScope('tok')).rejects.toBeInstanceOf(BookingRpcError);
  });
});

describe('assertPersonsWithinScope', () => {
  const partial = { isPartial: true, bookingPilgrimIds: ['bp-1', 'bp-2'] };
  const full = { isPartial: false, bookingPilgrimIds: [] };

  it('accepts anything for a full token', () => {
    expect(() =>
      assertPersonsWithinScope({ scope: full, submittedIds: ['x'], requireAll: true }),
    ).not.toThrow();
  });

  it('accepts exactly the token persons', () => {
    expect(() =>
      assertPersonsWithinScope({
        scope: partial,
        submittedIds: ['bp-2', 'bp-1'],
        requireAll: true,
      }),
    ).not.toThrow();
  });

  it('refuses a person outside the token', () => {
    expect(() =>
      assertPersonsWithinScope({
        scope: partial,
        submittedIds: ['bp-1', 'bp-9'],
        requireAll: false,
      }),
    ).toThrow(BookingValidationError);
  });

  it('refuses a completion that leaves a token person out, but allows it for a draft', () => {
    expect(() =>
      assertPersonsWithinScope({ scope: partial, submittedIds: ['bp-1'], requireAll: true }),
    ).toThrow(BookingValidationError);
    expect(() =>
      assertPersonsWithinScope({ scope: partial, submittedIds: ['bp-1'], requireAll: false }),
    ).not.toThrow();
  });
});
