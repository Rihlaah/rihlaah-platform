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
  orgPersonsConfig: unknown;
  tripPersonsConfigOverride: unknown;
  depositEnabled: boolean | null;
  depositPercentage: number | null;
}

let fixtures: Fixtures;
let rpcResult: { data: unknown[] | null; error: { message: string } | null };

const insertMock = vi.fn();
const rpcMock = vi.fn(async (_procedure: string, _args: Record<string, unknown>) => rpcResult);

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

// fetchPersonTypesForTrip and fetchDepositSettings read the same two settings
// tables, so the mock answers by the selected columns.
function resolveMaybeSingle(table: string, columns: string) {
  if (table === 'organization_booking_settings') {
    return columns.includes('persons_config')
      ? { data: { persons_config: fixtures.orgPersonsConfig }, error: null }
      : {
          data: {
            deposit_enabled_default: fixtures.depositEnabled,
            deposit_percentage_default: fixtures.depositPercentage,
          },
          error: null,
        };
  }
  if (table === 'trip_booking_settings') {
    return columns.includes('persons_config_override')
      ? { data: { persons_config_override: fixtures.tripPersonsConfigOverride }, error: null }
      : { data: { deposit_enabled: null, deposit_percentage: null }, error: null };
  }
  return { data: null, error: null };
}

function makeQueryBuilder(table: string) {
  let columns = '';
  const builder = {
    select: (selected: string) => {
      columns = selected ?? '';
      return builder;
    },
    eq: () => builder,
    in: () => builder,
    single: () => Promise.resolve(resolveSingle(table)),
    maybeSingle: () => Promise.resolve(resolveMaybeSingle(table, columns)),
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
    travelers: { Volwassenen: 1 },
    room_selection: [
      {
        room_type_count_id: 'rtc-1',
        room_type_label: 'Tweepersoonskamer',
        quantity: 1,
        occupancy: 1,
      },
    ],
    extras_selection: [],
    calculated_amounts: {
      total_amount: 1500,
      rooms_amount: 1500,
      extras_amount: 0,
      deposit_amount: null,
    },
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
    orgPersonsConfig: null,
    tripPersonsConfigOverride: null,
    depositEnabled: null,
    depositPercentage: null,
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

// --- Card #240: server-side recompute ---------------------------------------

// The §8 worked example: 2 adults + 1 child with a bed + 1 child without a
// bed + 1 baby, in a 2-persoons (x2 places) and a 1-persoons (x1 place).
const EXPECTED_TOTAL = 8125;
const EXPECTED_DEPOSIT = 2031.25;
const EXPECTED_PILGRIMS = 3;
const PROMO_DISCOUNT = 500;

const CARD_240_PERSON_TYPES = [
  { name: 'Volwassen', active: true, sortOrder: 1, price_rule: { kind: 'none' }, room_places: 1 },
  {
    name: 'Kinderen zonder bed',
    active: true,
    sortOrder: 2,
    price_rule: { kind: 'fixed', amount: 1375 },
    room_places: 0,
  },
  {
    name: 'Kind met bed',
    active: true,
    sortOrder: 3,
    price_rule: { kind: 'discount', amount: 125 },
    room_places: 1,
  },
  {
    name: 'Baby',
    active: true,
    sortOrder: 4,
    price_rule: { kind: 'fixed', amount: 350 },
    room_places: 0,
  },
];

const CARD_240_ROOM_TYPE_COUNTS: RoomTypeCount[] = [
  {
    id: 'rtc-single',
    room_type: '1-persoons',
    price_per_person: 2675,
    is_bookable: true,
    count: 5,
    price_label: '',
  },
  {
    id: 'rtc-double',
    room_type: '2-persoons',
    price_per_person: 1925,
    is_bookable: true,
    count: 5,
    price_label: '',
  },
];

function card240Params(overrides: Partial<CreateBookingParams> = {}): CreateBookingParams {
  return baseParams({
    travelers: {
      Volwassen: 2,
      'Kind met bed': 1,
      'Kinderen zonder bed': 1,
      Baby: 1,
    },
    room_selection: [
      { room_type_count_id: 'rtc-double', room_type_label: '2-persoons', quantity: 2 },
      { room_type_count_id: 'rtc-single', room_type_label: '1-persoons', quantity: 1 },
    ],
    payment_method: 'deposit',
    ...overrides,
  });
}

function lastRpcArgs(): Record<string, unknown> {
  return (rpcMock.mock.calls.at(-1)?.[1] ?? {}) as Record<string, unknown>;
}

function lastRpcAmounts(): Record<string, number | null> {
  return lastRpcArgs().p_calculated_amounts as Record<string, number | null>;
}

describe('createBooking server-side recompute (card #240 §8)', () => {
  beforeEach(() => {
    fixtures.roomTypeCounts = CARD_240_ROOM_TYPE_COUNTS;
    fixtures.orgPersonsConfig = CARD_240_PERSON_TYPES;
    fixtures.depositEnabled = true;
    fixtures.depositPercentage = 25;
  });

  it('stores the §8 amounts and pilgrims count from the configured price rules', async () => {
    const { createBooking } = await importService();

    await createBooking(card240Params());

    expect(lastRpcAmounts()).toEqual({
      rooms_amount: 6525,
      persons_amount: 1725,
      persons_discount_amount: 125,
      extras_amount: 0,
      total_amount: 8125,
      deposit_amount: 2031.25,
    });
    expect(lastRpcArgs().p_pilgrims_count).toBe(EXPECTED_PILGRIMS);
  });

  it('overrides a tampered client total with the server amounts and warns', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { createBooking } = await importService();

    await createBooking(
      card240Params({
        calculated_amounts: {
          total_amount: 1,
          rooms_amount: 1,
          extras_amount: 0,
          deposit_amount: 0,
        },
      }),
    );

    expect(lastRpcAmounts().total_amount).toBe(EXPECTED_TOTAL);
    expect(warn).toHaveBeenCalledWith(
      '[booking/create] client amounts differ from the server recompute',
      expect.objectContaining({ mismatched: expect.arrayContaining(['total_amount']) }),
    );
    warn.mockRestore();
  });

  it('does not warn when the client priced the booking the same way', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { createBooking } = await importService();

    await createBooking(
      card240Params({
        calculated_amounts: {
          total_amount: 8125,
          rooms_amount: 6525,
          extras_amount: 0,
          persons_amount: 1725,
          persons_discount_amount: 125,
          deposit_amount: 2031.25,
        },
      }),
    );

    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('rejects a room selection that does not cover the booked places', async () => {
    const { createBooking } = await importService();
    const { BookingValidationError } = await import('@/lib/services/booking/booking-errors');

    const tooFewPlaces = card240Params({
      room_selection: [
        { room_type_count_id: 'rtc-double', room_type_label: '2-persoons', quantity: 2 },
      ],
    });

    await expect(createBooking(tooFewPlaces)).rejects.toBeInstanceOf(BookingValidationError);
    await expect(createBooking(tooFewPlaces)).rejects.toThrow(
      'Het aantal gekozen kamerplekken (2) komt niet overeen',
    );
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('leaves the promo discount to the RPC: amounts stay gross', async () => {
    const { createBooking } = await importService();

    await createBooking(card240Params({ discount_amount: PROMO_DISCOUNT, discount_code_id: null }));

    expect(lastRpcAmounts().total_amount).toBe(EXPECTED_TOTAL);
    expect(lastRpcAmounts().deposit_amount).toBe(EXPECTED_DEPOSIT);
    expect(lastRpcArgs().p_discount_amount).toBe(PROMO_DISCOUNT);
  });

  it('sends no deposit amount for a full payment', async () => {
    const { createBooking } = await importService();

    await createBooking(card240Params({ payment_method: 'full' }));

    expect(lastRpcAmounts().deposit_amount).toBeNull();
  });
});

// The backfilled legacy configuration (Volwassenen / Kinderen / Baby's, all
// priced by their room place) must price exactly like it did before this card.
describe('createBooking with the legacy person configuration', () => {
  beforeEach(() => {
    fixtures.roomTypeCounts = [
      {
        id: 'rtc-1',
        room_type: '2-persoons',
        price_per_person: 1500,
        is_bookable: true,
        count: 5,
        price_label: '',
      },
    ];
  });

  it('counts the baby out of pilgrims_count and charges nothing for it', async () => {
    const { createBooking } = await importService();

    await createBooking(
      baseParams({
        travelers: { Volwassenen: 2, Kinderen: 1, "Baby's": 1 },
        room_selection: [
          { room_type_count_id: 'rtc-1', room_type_label: '2-persoons', quantity: 3 },
        ],
        pilgrims_count: 3,
      }),
    );

    expect(lastRpcArgs().p_pilgrims_count).toBe(EXPECTED_PILGRIMS);
    expect(lastRpcAmounts()).toEqual({
      rooms_amount: 4500,
      persons_amount: 0,
      persons_discount_amount: 0,
      extras_amount: 0,
      total_amount: 4500,
      deposit_amount: null,
    });
  });
});
