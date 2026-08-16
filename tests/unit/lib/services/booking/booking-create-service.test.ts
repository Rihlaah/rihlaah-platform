import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CreateBookingParams, RoomTypeCount } from '@/lib/services/booking/booking-types';

// --- Supabase mock harness --------------------------------------------------
//
// createBooking() touches trips, room_type_counts, trip_booking_settings,
// organization_booking_settings, the rpc_create_booking_with_pilgrims RPC,
// and (conditionally) org_alerts. A single table-aware query builder keeps
// every test focused on the data it actually cares about.

interface Fixtures {
  trip: { trip_code: string } | null;
  roomTypeCounts: RoomTypeCount[];
  tripExtrasOverride: { extras_config_override: unknown } | null;
  orgExtrasConfig: { extras_config: unknown } | null;
}

let fixtures: Fixtures;
let rpcResult: { data: unknown[] | null; error: { message: string } | null };

const insertMock = vi.fn();
const rpcMock = vi.fn(async () => rpcResult);

function resolveSingle(table: string) {
  if (table === 'trips') {
    return fixtures.trip
      ? { data: fixtures.trip, error: null }
      : { data: null, error: { message: 'not found' } };
  }
  if (table === 'trip_booking_settings') {
    return { data: fixtures.tripExtrasOverride, error: null };
  }
  if (table === 'organization_booking_settings') {
    return { data: fixtures.orgExtrasConfig, error: null };
  }
  return { data: null, error: null };
}

function resolveAwait(table: string) {
  if (table === 'room_type_counts') {
    return { data: fixtures.roomTypeCounts, error: null };
  }
  return { data: null, error: null };
}

function makeQueryBuilder(table: string) {
  const builder = {
    select: () => builder,
    eq: () => builder,
    in: () => builder,
    single: () => Promise.resolve(resolveSingle(table)),
    insert: (row: unknown) => {
      insertMock(table, row);
      return Promise.resolve({ data: null, error: null });
    },
    then: (onFulfilled: (value: unknown) => unknown, onRejected?: (reason: unknown) => unknown) =>
      Promise.resolve(resolveAwait(table)).then(onFulfilled, onRejected),
  };
  return builder;
}

const fromMock = vi.fn((table: string) => makeQueryBuilder(table));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: fromMock, rpc: rpcMock }),
}));

// --- Fixtures ----------------------------------------------------------------

function baseParams(overrides: Partial<CreateBookingParams> = {}): CreateBookingParams {
  return {
    trip_id: 'trip-1',
    organization_id: 'org-1',
    main_booker: {
      first_name: 'Fatima',
      last_name: 'Al-Zahra',
      emailadres: 'fatima@example.com',
      phone: '0612345678',
      address: 'Teststraat 1',
      postal_code: '1234 AB',
      city: 'Amsterdam',
      land: 'Nederland',
      date_of_birth: '1990-01-01',
      aanhef: 'mevrouw',
    },
    room_selection: [
      {
        room_type_count_id: 'rtc-1',
        room_type_label: 'Tweepersoonskamer',
        quantity: 1,
        occupancy: 1,
      },
    ],
    extras_selection: [],
    calculated_amounts: { subtotal: 1500, discount: 0, total: 1500 },
    payment_method: 'full',
    payment_provider: 'ideal',
    pilgrims_count: 1,
    ...overrides,
  } as CreateBookingParams;
}

const RPC_SUCCESS_ROW = {
  booking_id: 'bk-1',
  booking_number: 'BK-0001',
  created_at: '2026-01-01T00:00:00.000Z',
  payment_status: 'unpaid',
  booking_status: 'pending',
  version: 1,
};

beforeEach(() => {
  fixtures = {
    trip: { trip_code: 'TRIP01' },
    roomTypeCounts: [
      {
        id: 'rtc-1',
        room_type: 'tweepersoonskamer',
        price_per_person: 1500,
        is_bookable: true,
        count: 5,
        price_label: '',
      },
    ],
    tripExtrasOverride: null,
    orgExtrasConfig: { extras_config: [] },
  };
  rpcResult = { data: [RPC_SUCCESS_ROW], error: null };
  insertMock.mockClear();
  rpcMock.mockClear();
  fromMock.mockClear();
});

afterEach(() => {
  vi.clearAllMocks();
});

function importService() {
  return import('@/lib/services/booking/booking-create-service');
}

// TC-BOOK-001: full happy path through fetchTripCode ->
// rpc_create_booking_with_pilgrims -> cash-alert check.
describe('createBooking (TC-BOOK-001 happy path)', () => {
  it('creates a booking and returns booking_number with pending/unpaid status', async () => {
    const { createBooking } = await importService();

    const result = await createBooking(baseParams());

    expect(result.success).toBe(true);
    expect(result.booking.id).toBe('bk-1');
    expect(result.booking.booking_number).toBe('BK-0001');
    expect(result.booking.booking_status).toBe('pending');
    expect(result.booking.payment_status).toBe('unpaid');
  });
});

// TC-BOOK-007: createCashPaymentAlertIfNeeded / isCashPayment detection,
// exercised black-box through createBooking() since the helpers are not
// exported. Verified via whether an org_alerts row was inserted.
describe('createBooking cash-payment alert (TC-BOOK-007)', () => {
  it.each(['cash', 'Contant betalen op kantoor', 'CONTANT BETALEN'])(
    'creates an org_alerts row with category financial for provider %s',
    async (provider) => {
      const { createBooking } = await importService();

      await createBooking(baseParams({ payment_provider: provider }));

      const orgAlertCalls = insertMock.mock.calls.filter(([table]) => table === 'org_alerts');
      expect(orgAlertCalls).toHaveLength(1);
      expect(orgAlertCalls[0][1]).toMatchObject({
        category: 'financial',
        booking_id: 'bk-1',
      });
    },
  );

  it.each(['ideal', 'bancontact', undefined])(
    'does not create an org_alerts row for non-cash provider %s',
    async (provider) => {
      const { createBooking } = await importService();

      await createBooking(baseParams({ payment_provider: provider }));

      const orgAlertCalls = insertMock.mock.calls.filter(([table]) => table === 'org_alerts');
      expect(orgAlertCalls).toHaveLength(0);
    },
  );
});

// TC-BOOK-009: translateRpcErrorMessage, exercised black-box through the RPC
// error path of createBooking().
describe('createBooking RPC error translation (TC-BOOK-009)', () => {
  it('translates a DISCOUNT_LIMIT_REACHED RPC error to the Dutch message', async () => {
    rpcResult = { data: null, error: { message: 'ERROR: DISCOUNT_LIMIT_REACHED' } };
    const { createBooking } = await importService();
    const { BookingRpcError } = await import('@/lib/services/booking/booking-errors');

    await expect(createBooking(baseParams())).rejects.toBeInstanceOf(BookingRpcError);
    await expect(createBooking(baseParams())).rejects.toThrow(
      'Het limiet voor deze kortingscode is bereikt.',
    );
  });

  it('passes through an unrelated RPC error message unchanged', async () => {
    rpcResult = { data: null, error: { message: 'Trip is fully booked' } };
    const { createBooking } = await importService();

    await expect(createBooking(baseParams())).rejects.toThrow('Trip is fully booked');
  });
});
