import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { attachPilgrimsToImportedBooking } from '@/lib/services/import/csv-booking-pilgrim-attacher';

import type { ValidatedCsvBookingRow } from '@/lib/services/import/csv-booking-row-schema';

const provisionAccountMock = vi.fn(async (input: { email: string }) => ({
  authUserId: `auth-${input.email}`,
  created: true,
  neverSignedIn: true,
}));
vi.mock('@/lib/auth/provision-account', () => ({
  provisionAccount: (input: { email: string }) => provisionAccountMock(input),
}));

const rpcMock = vi.fn();
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ rpc: rpcMock }),
}));

function row(overrides: Partial<ValidatedCsvBookingRow> = {}): ValidatedCsvBookingRow {
  return {
    booking_reference: 'BK001',
    trip_id: '123e4567-e89b-42d3-a456-426614174000',
    pilgrim_first_name: 'Ahmed',
    pilgrim_last_name: 'Al-Hassan',
    pilgrim_email: 'ahmed@example.com',
    pilgrim_phone: '+31611111111',
    pilgrim_gender: 'male',
    pilgrim_birthdate: '1980-01-15',
    pilgrim_address: 'Street 1',
    pilgrim_postal_code: '1011AA',
    pilgrim_city: 'Amsterdam',
    pilgrim_country: 'NL',
    room_type_count_id: '123e4567-e89b-42d3-a456-426614174001',
    room_type_label: '4-persoons',
    payment_method: 'full',
    ...overrides,
  } as ValidatedCsvBookingRow;
}

beforeEach(() => {
  rpcMock.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('attachPilgrimsToImportedBooking', () => {
  it('issues a token, resolves auth users, and calls completion RPC with shaped payload', async () => {
    rpcMock.mockImplementation((name: string) => {
      if (name === 'rpc_generate_booking_completion_token') {
        return { data: [{ token: 'tok-123' }], error: null };
      }
      if (name === 'rpc_complete_booking_with_pilgrims') {
        return { data: null, error: null };
      }
      return { data: null, error: { message: `unknown rpc ${name}` } };
    });

    const outcome = await attachPilgrimsToImportedBooking({
      bookingId: 'b-1',
      organizationId: 'o-1',
      actorAuthUserId: 'actor-1',
      pilgrimRefs: [{ bookingPilgrimId: 'bp-1', row: row() }],
    });

    expect(outcome).toEqual({ pilgrimsAttached: 1, errors: [] });
    expect(provisionAccountMock).toHaveBeenCalledWith({
      email: 'ahmed@example.com',
      organizationId: 'o-1',
      role: 'pilgrim',
      actorAuthUserId: 'actor-1',
    });
    expect(rpcMock).toHaveBeenCalledTimes(2);

    const completionCall = rpcMock.mock.calls.find(
      ([name]) => name === 'rpc_complete_booking_with_pilgrims',
    );
    expect(completionCall?.[1].p_token).toBe('tok-123');
    const pilgrims = completionCall?.[1].p_pilgrims_data as Array<Record<string, unknown>>;
    expect(pilgrims).toHaveLength(1);
    expect(pilgrims[0]).toMatchObject({
      booking_pilgrim_id: 'bp-1',
      auth_user_id: 'auth-ahmed@example.com',
      first_name: 'Ahmed',
      last_name: 'Al-Hassan',
      email: 'ahmed@example.com',
      birthdate: '1980-01-15',
      gender: 'male',
      address: 'Street 1',
      postal_code: '1011AA',
      city: 'Amsterdam',
      preferred_roomtype: '4-persoons',
    });
  });

  it('returns error string instead of throwing when completion RPC fails', async () => {
    rpcMock.mockImplementation((name: string) => {
      if (name === 'rpc_generate_booking_completion_token') {
        return { data: [{ token: 'tok-x' }], error: null };
      }
      return { data: null, error: { message: 'pilgrim count mismatch' } };
    });

    const outcome = await attachPilgrimsToImportedBooking({
      bookingId: 'b-1',
      organizationId: 'o-1',
      actorAuthUserId: 'actor-1',
      pilgrimRefs: [{ bookingPilgrimId: 'bp-1', row: row() }],
    });

    expect(outcome.pilgrimsAttached).toBe(0);
    expect(outcome.errors).toHaveLength(1);
    expect(outcome.errors[0]).toContain('pilgrim count mismatch');
  });

  it('returns error when token RPC returns no token', async () => {
    rpcMock.mockImplementation(() => ({ data: [{}], error: null }));

    const outcome = await attachPilgrimsToImportedBooking({
      bookingId: 'b-1',
      organizationId: 'o-1',
      actorAuthUserId: 'actor-1',
      pilgrimRefs: [{ bookingPilgrimId: 'bp-1', row: row() }],
    });

    expect(outcome.pilgrimsAttached).toBe(0);
    expect(outcome.errors[0]).toMatch(/no token/i);
  });

  it('names a disabled app that the completion RPC refuses', async () => {
    rpcMock.mockImplementation((name: string) =>
      name === 'rpc_generate_booking_completion_token'
        ? { data: [{ token: 'tok-123' }], error: null }
        : {
            data: null,
            error: { code: '23514', message: 'nobody can be added', details: 'app_disabled' },
          },
    );

    const outcome = await attachPilgrimsToImportedBooking({
      bookingId: 'b-1',
      organizationId: 'o-1',
      actorAuthUserId: 'actor-1',
      pilgrimRefs: [{ bookingPilgrimId: 'bp-1', row: row() }],
    });

    expect(outcome).toEqual({
      pilgrimsAttached: 0,
      errors: [
        'De app van dit bedrijf is uitgeschakeld: er kunnen geen personen worden toegevoegd.',
      ],
    });
  });
});
