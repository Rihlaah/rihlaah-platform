import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CreateBookingParams, RoomTypeCount } from '@/lib/services/booking/booking-types';

// --- Supabase mock harness --------------------------------------------------
//
// createBooking() touches trips, room_type_counts, trip_booking_settings,
// organization_booking_settings, the rpc_create_public_booking RPC,
// and (conditionally) org_alerts. A single table-aware query builder keeps
// every test focused on the data it actually cares about.

interface Fixtures {
  trip: { trip_code: string; start_date?: string; type?: string } | null;
  roomTypeCounts: RoomTypeCount[];
  orgSettings: Record<string, unknown> | null;
  tripSettings: Record<string, unknown> | null;
  organization: Record<string, unknown> | null;
  discountCode: Record<string, unknown> | null;
}

let fixtures: Fixtures;
let rpcResult: { data: unknown[] | null; error: { message: string } | null };
// A table listed here answers every read with this error.
let readErrors: Record<string, { message: string }>;

const insertMock = vi.fn();
const supersedeMock = vi.fn(async (_lookup: unknown) => undefined);

vi.mock('@/lib/repositories/hotel-stay-repository', () => ({
  fetchTripHotels: async () => [
    { id: 'acc-voco', upgradeOfId: null },
    { id: 'acc-address', upgradeOfId: 'acc-voco' },
    { id: 'acc-fairmont', upgradeOfId: 'acc-voco' },
  ],
}));

vi.mock('@/lib/services/booking/open-booking-guard', () => ({
  supersedeOpenBookingsForEmail: (lookup: unknown) => supersedeMock(lookup),
}));
// fn_apply_discount_code (card #297, contract §C.3) and booking_create_replay
// (UC-CHAOS-003) answer from their own fixtures; every other procedure is the
// create RPC rpc_create_public_booking.
let discountRpcResult: { data: unknown[] | null; error: { message: string } | null };
let replayRpcResult: { data: unknown[] | null; error: { message: string } | null };
const OWN_FIXTURE_RPCS: Record<string, () => typeof rpcResult> = {
  fn_apply_discount_code: () => discountRpcResult,
  booking_create_replay: () => replayRpcResult,
};
const rpcMock = vi.fn(
  async (procedure: string, _args: Record<string, unknown>) =>
    OWN_FIXTURE_RPCS[procedure]?.() ?? rpcResult,
);

// Each table answers with its whole fixture row, whatever columns were
// selected, so the harness does not depend on how the service splits or
// combines its selects.
const ROWS_BY_TABLE: Record<string, () => unknown> = {
  trips: () => fixtures.trip,
  organization_booking_settings: () => fixtures.orgSettings,
  trip_booking_settings: () => fixtures.tripSettings,
  organizations: () => fixtures.organization,
  discount_codes: () => fixtures.discountCode,
};

function resolveRow(table: string) {
  if (readErrors[table]) {
    return { data: null, error: readErrors[table] };
  }
  const row = ROWS_BY_TABLE[table]?.() ?? null;
  if (table === 'trips' && !row) {
    return { data: null, error: { message: 'not found' } };
  }
  return { data: row, error: null };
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
    single: () => Promise.resolve(resolveRow(table)),
    maybeSingle: () => Promise.resolve(resolveRow(table)),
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
    orgSettings: {
      persons_config: null,
      deposit_enabled_default: null,
      deposit_percentage_default: null,
      payment_providers_default: { ideal: true, bancontact: true, cash: true },
      extras_config: [],
    },
    tripSettings: {
      persons_config_override: null,
      deposit_enabled: null,
      deposit_percentage: null,
      enable_booking_url: true,
      trip_is_bookable: true,
      is_sold_out: false,
      payment_providers: null,
      extras_config_override: null,
    },
    organization: { payment_processor: null, stripe_account_id: 'acct_1' },
    discountCode: null,
  };
  readErrors = {};
  supersedeMock.mockClear();
  rpcResult = { data: [RPC_SUCCESS_ROW], error: null };
  discountRpcResult = { data: [], error: null };
  replayRpcResult = { data: [], error: null };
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
// rpc_create_public_booking -> cash-alert check.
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

// Card #766: a Hajj trip is never bookable, whatever its booking switches say.
describe('createBooking Hajj trip (card #766)', () => {
  it('refuses it before the create procedure', async () => {
    fixtures.trip = { trip_code: 'TRIP01', type: 'hajj' };
    const { createBooking } = await importService();

    await expect(createBooking(baseParams())).rejects.toMatchObject({ code: 'TRIP_NOT_BOOKABLE' });
    expect(rpcMock).not.toHaveBeenCalledWith('rpc_create_public_booking', expect.anything());
    expect(rpcMock).not.toHaveBeenCalledWith('rpc_create_booking_with_pilgrims', expect.anything());
  });
});

// TC-BOOK-007: createCashPaymentAlertIfNeeded / isCashPayment detection,
// exercised black-box through createBooking() since the helpers are not
// exported. Verified via whether rpc_raise_org_alert was called (card #297,
// PLAT-225: org alerts go through the dedup RPC, never a direct insert).
describe('createBooking cash-payment alert (TC-BOOK-007)', () => {
  it.each(['cash', 'Contant betalen op kantoor', 'CONTANT BETALEN'])(
    'raises an org alert with category financial for provider %s',
    async (provider) => {
      const { createBooking } = await importService();

      await createBooking(baseParams({ payment_provider: provider }));

      const orgAlertCalls = rpcMock.mock.calls.filter(
        ([procedure]) => procedure === 'rpc_raise_org_alert',
      );
      expect(orgAlertCalls).toHaveLength(1);
      expect(orgAlertCalls[0][1]).toMatchObject({
        p_category: 'financial',
        p_booking_id: 'bk-1',
        p_title: 'Contante boeking verificatie',
      });
      expect(insertMock.mock.calls.filter(([table]) => table === 'org_alerts')).toHaveLength(0);
    },
  );

  it.each(['ideal', 'bancontact'])(
    'does not raise an org alert for non-cash provider %s',
    async (provider) => {
      const { createBooking } = await importService();

      await createBooking(baseParams({ payment_provider: provider }));

      const orgAlertCalls = rpcMock.mock.calls.filter(
        ([procedure]) => procedure === 'rpc_raise_org_alert',
      );
      expect(orgAlertCalls).toHaveLength(0);
    },
  );
});

// TC-BOOK-009 / card #297: RPC RAISE codes become coded refusals (409, no
// P1); anything else stays an internal BookingRpcError.
describe('createBooking RPC error translation (TC-BOOK-009)', () => {
  it('maps a DISCOUNT_LIMIT_REACHED RPC error to DISCOUNT_EXHAUSTED', async () => {
    rpcResult = { data: null, error: { message: 'DISCOUNT_LIMIT_REACHED' } };
    const { createBooking } = await importService();

    await expect(createBooking(baseParams())).rejects.toMatchObject({
      code: 'DISCOUNT_EXHAUSTED',
      extra: { new_total_cents: 150000 },
    });
  });

  it('keeps an unrelated RPC error internal', async () => {
    rpcResult = { data: null, error: { message: 'Trip is fully booked' } };
    const { createBooking } = await importService();
    const { BookingRpcError } = await import('@/lib/services/booking/booking-errors');

    await expect(createBooking(baseParams())).rejects.toBeInstanceOf(BookingRpcError);
  });
});

// --- Card #240: server-side recompute ---------------------------------------

// The §8 worked example: 2 adults + 1 child with a bed + 1 child without a
// bed + 1 baby, in a 2-persoons (x2 places) and a 1-persoons (x1 place).
const EXPECTED_TOTAL = 8125;
const EXPECTED_DEPOSIT = 2031.25;
const EXPECTED_PILGRIMS = 3;
const PROMO_DISCOUNT = 500;
const DISCOUNT_CODE_ID = '44444444-4444-4444-8444-444444444444';

function fixedDiscountCode(value: number, overrides: Record<string, unknown> = {}) {
  return {
    id: DISCOUNT_CODE_ID,
    organization_id: 'org-1',
    code: 'ZOMER',
    value,
    discount_type: 'fixed',
    discount_scope: 'total',
    applies_to_all_trips: true,
    min_booking_amount: null,
    max_uses: null,
    used_count: 0,
    is_active: true,
    starts_at: null,
    expires_at: null,
    discount_code_trips: null,
    ...overrides,
  };
}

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

function createRpcCalls() {
  return rpcMock.mock.calls.filter(([procedure]) => procedure === 'rpc_create_public_booking');
}

function lastRpcArgs(): Record<string, unknown> {
  return (createRpcCalls().at(-1)?.[1] ?? {}) as Record<string, unknown>;
}

function discountRpcArgs(): Record<string, unknown> {
  const call = rpcMock.mock.calls.find(([procedure]) => procedure === 'fn_apply_discount_code');
  return (call?.[1] ?? {}) as Record<string, unknown>;
}

function applyDiscountCents(amountCents: number): void {
  discountRpcResult = {
    data: [
      { discount_code_id: DISCOUNT_CODE_ID, discount_amount_cents: amountCents, code: 'ZOMER' },
    ],
    error: null,
  };
}

function lastRpcAmounts(): Record<string, number | null> {
  return lastRpcArgs().p_calculated_amounts as Record<string, number | null>;
}

describe('createBooking server-side recompute (card #240 §8)', () => {
  beforeEach(() => {
    fixtures.roomTypeCounts = CARD_240_ROOM_TYPE_COUNTS;
    fixtures.orgSettings = {
      ...fixtures.orgSettings,
      persons_config: CARD_240_PERSON_TYPES,
      deposit_enabled_default: true,
      deposit_percentage_default: 25,
    };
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

  it('names the room from the trip when the request sends only the room id (site API)', async () => {
    const { createBooking } = await importService();

    await createBooking(
      card240Params({
        room_selection: [
          { room_type_count_id: 'rtc-double', quantity: 2 },
          { room_type_count_id: 'rtc-single', quantity: 1 },
        ] as CreateBookingParams['room_selection'],
      }),
    );

    expect(lastRpcArgs().p_room_selection).toEqual([
      expect.objectContaining({ room_type: '2-persoons', room_type_label: '2-persoons' }),
      expect.objectContaining({ room_type: '1-persoons', room_type_label: '1-persoons' }),
    ]);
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
    expect(createRpcCalls()).toHaveLength(0);
  });

  it('leaves the promo discount to the RPC: amounts stay gross, only the stored code is sent', async () => {
    fixtures.discountCode = fixedDiscountCode(PROMO_DISCOUNT);
    applyDiscountCents(PROMO_DISCOUNT * 100);
    const { createBooking } = await importService();

    await createBooking(
      card240Params({
        discount_code_id: DISCOUNT_CODE_ID,
        discount_amount: EXPECTED_TOTAL,
      } as Partial<CreateBookingParams>),
    );

    expect(lastRpcAmounts().total_amount).toBe(EXPECTED_TOTAL);
    expect(lastRpcAmounts().deposit_amount).toBe(EXPECTED_DEPOSIT);
    expect(lastRpcArgs().p_discount_code).toBe('ZOMER');
    expect(lastRpcArgs()).not.toHaveProperty('p_discount_amount');
    expect(lastRpcArgs()).not.toHaveProperty('p_discount_code_id');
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

// --- Card #297: the server decides bookability, method, discount and total ---

const BASE_TOTAL_CENTS = 150000;
const FULL_PERCENT = 100;
const TEN_PERCENT = 10;
const TEN_PERCENT_TOTAL_CENTS = 135000;
const TEN_PERCENT_AMOUNT = 150;

async function refusalCodeOf(params: CreateBookingParams): Promise<unknown> {
  const { createBooking } = await importService();
  return createBooking(params).then(
    () => null,
    (error: { code?: string }) => error.code ?? error,
  );
}

describe('createBooking refusals before any write (card #297, #448)', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  it.each([
    ['a non-EUR currency', () => baseParams({ currency: 'usd' }), 'INVALID_CURRENCY'],
    [
      'no travelers',
      () => baseParams({ travelers: {}, pilgrims_count: undefined }),
      'PILGRIMS_REQUIRED',
    ],
    [
      'an unoffered payment method',
      () => baseParams({ payment_provider: 'creditcard' }),
      'PAYMENT_METHOD_UNAVAILABLE',
    ],
  ])('refuses %s with %s', async (_label, build, code) => {
    expect(await refusalCodeOf(build())).toBe(code);
    expect(createRpcCalls()).toHaveLength(0);
    expect(supersedeMock).not.toHaveBeenCalled();
  });

  it('refuses a trip that is not bookable', async () => {
    fixtures.tripSettings = { ...fixtures.tripSettings, trip_is_bookable: false };

    expect(await refusalCodeOf(baseParams())).toBe('TRIP_NOT_BOOKABLE');
    expect(supersedeMock).not.toHaveBeenCalled();
  });

  it('refuses a trip that has departed (card #563, PLAT-034)', async () => {
    fixtures.trip = { trip_code: 'TRIP01', start_date: '2020-01-01' };

    expect(await refusalCodeOf(baseParams())).toBe('TRIP_NOT_BOOKABLE');
    expect(createRpcCalls()).toHaveLength(0);
    expect(supersedeMock).not.toHaveBeenCalled();
  });

  it('refuses a sold-out trip', async () => {
    fixtures.tripSettings = { ...fixtures.tripSettings, is_sold_out: true };

    expect(await refusalCodeOf(baseParams())).toBe('TRIP_SOLD_OUT');
  });

  it('refuses a room type that is no longer bookable', async () => {
    fixtures.roomTypeCounts = [{ ...fixtures.roomTypeCounts[0], is_bookable: false }];

    expect(await refusalCodeOf(baseParams())).toBe('ROOM_NOT_BOOKABLE');
  });

  it('refuses an online method when the Stripe org has no account', async () => {
    fixtures.organization = { payment_processor: 'stripe', stripe_account_id: null };

    expect(await refusalCodeOf(baseParams({ payment_provider: 'online' }))).toBe(
      'PAYMENT_PROVIDER_NOT_CONNECTED',
    );
    expect(createRpcCalls()).toHaveLength(0);
  });

  it('still books cash when the org has no online processor', async () => {
    fixtures.organization = { payment_processor: 'stripe', stripe_account_id: null };

    expect(await refusalCodeOf(baseParams({ payment_provider: 'cash' }))).toBeNull();
  });

  it('supersedes the earlier open booking only once every check passed', async () => {
    const { createBooking } = await importService();

    await createBooking(baseParams());

    expect(supersedeMock).toHaveBeenCalledWith({
      organizationId: 'org-1',
      tripId: 'trip-1',
      email: 'fatima@example.com',
      idempotencyKey: null,
    });
  });
});

describe('createBooking discount and total (card #297, #437/#447/#478)', () => {
  it('ignores a client discount amount without a code', async () => {
    const { createBooking } = await importService();

    await createBooking(baseParams({ discount_amount: 1500 } as Partial<CreateBookingParams>));

    expect(lastRpcArgs()).not.toHaveProperty('p_discount_amount');
    expect(lastRpcArgs().p_discount_code).toBeNull();
    expect(discountRpcArgs()).toEqual({});
  });

  it('prices a code through fn_apply_discount_code on the server subtotal', async () => {
    fixtures.discountCode = fixedDiscountCode(TEN_PERCENT, { discount_type: 'percentage' });
    applyDiscountCents(TEN_PERCENT_AMOUNT * 100);
    const { createBooking } = await importService();

    await createBooking(
      baseParams({
        discount_code_id: DISCOUNT_CODE_ID,
        expected_total_cents: TEN_PERCENT_TOTAL_CENTS,
      }),
    );

    expect(discountRpcArgs()).toEqual({
      p_organization_id: 'org-1',
      p_trip_id: 'trip-1',
      p_code: 'ZOMER',
      p_subtotal_cents: BASE_TOTAL_CENTS,
      p_pax_count: 1,
    });
    expect(lastRpcArgs().p_discount_code).toBe('ZOMER');
  });

  it('accepts a total of zero that follows from a stored 100 % code', async () => {
    fixtures.discountCode = fixedDiscountCode(FULL_PERCENT, { discount_type: 'percentage' });
    applyDiscountCents(BASE_TOTAL_CENTS);
    const { createBooking } = await importService();

    const result = await createBooking(
      baseParams({ discount_code_id: DISCOUNT_CODE_ID, expected_total_cents: 0 }),
    );

    expect(result.success).toBe(true);
    expect(lastRpcArgs().p_discount_code).toBe('ZOMER');
  });

  it.each([
    ['DISCOUNT_EXPIRED', 'DISCOUNT_EXPIRED'],
    ['DISCOUNT_EXHAUSTED', 'DISCOUNT_EXHAUSTED'],
    ['DISCOUNT_INVALID', 'DISCOUNT_INVALID'],
    ['DISCOUNT_LIMIT_REACHED', 'DISCOUNT_EXHAUSTED'],
    ['DISCOUNT_INACTIVE', 'DISCOUNT_INVALID'],
  ])('refuses a %s decision with %s and the total without the code', async (raised, code) => {
    fixtures.discountCode = fixedDiscountCode(PROMO_DISCOUNT);
    discountRpcResult = { data: null, error: { message: raised } };
    const { createBooking } = await importService();

    await expect(
      createBooking(baseParams({ discount_code_id: DISCOUNT_CODE_ID })),
    ).rejects.toMatchObject({
      code,
      extra: { new_total_cents: BASE_TOTAL_CENTS, discount_code: 'ZOMER' },
    });
    expect(createRpcCalls()).toHaveLength(0);
  });

  it('refuses an unknown code id with DISCOUNT_INVALID', async () => {
    expect(await refusalCodeOf(baseParams({ discount_code_id: DISCOUNT_CODE_ID }))).toBe(
      'DISCOUNT_INVALID',
    );
  });

  it('refuses a displayed total that differs from the server total with PRICE_CHANGED', async () => {
    const { createBooking } = await importService();

    await expect(
      createBooking(baseParams({ expected_total_cents: BASE_TOTAL_CENTS - 100 })),
    ).rejects.toMatchObject({
      code: 'PRICE_CHANGED',
      extra: { new_total_cents: BASE_TOTAL_CENTS },
    });
    expect(createRpcCalls()).toHaveLength(0);
  });

  it('books when the displayed total matches the server total', async () => {
    expect(await refusalCodeOf(baseParams({ expected_total_cents: BASE_TOTAL_CENTS }))).toBeNull();
  });
});

// --- Load-gate PR 8 (P3.2): settings precedence, characterised before the
// settings reads were combined. The customer-facing outcome must not change.

const TRIP_VISA_PRICE = 250;
const ORG_VISA_PRICE = 100;
const VISA_EXTRA = { code: 'visum', name: 'Visum', price_type: 'per_person', is_active: true };

function tablesRead(): string[] {
  return fromMock.mock.calls.map(([table]) => table);
}

describe('createBooking settings precedence (load-gate PR 8)', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  it('takes the trip deposit over the organization default', async () => {
    fixtures.roomTypeCounts = CARD_240_ROOM_TYPE_COUNTS;
    fixtures.orgSettings = {
      ...fixtures.orgSettings,
      persons_config: CARD_240_PERSON_TYPES,
      deposit_enabled_default: false,
      deposit_percentage_default: 50,
    };
    fixtures.tripSettings = {
      ...fixtures.tripSettings,
      deposit_enabled: true,
      deposit_percentage: 25,
    };
    const { createBooking } = await importService();

    await createBooking(card240Params());

    expect(lastRpcAmounts().deposit_amount).toBe(EXPECTED_DEPOSIT);
  });

  it('charges no deposit when neither the trip nor the organization configures one', async () => {
    fixtures.roomTypeCounts = CARD_240_ROOM_TYPE_COUNTS;
    fixtures.orgSettings = { ...fixtures.orgSettings, persons_config: CARD_240_PERSON_TYPES };
    const { createBooking } = await importService();

    await createBooking(card240Params());

    expect(lastRpcAmounts().deposit_amount).toBe(0);
  });

  it('takes the trip person types over the organization ones', async () => {
    fixtures.roomTypeCounts = CARD_240_ROOM_TYPE_COUNTS;
    fixtures.tripSettings = {
      ...fixtures.tripSettings,
      persons_config_override: CARD_240_PERSON_TYPES,
    };
    const { createBooking } = await importService();

    await createBooking(card240Params({ payment_method: 'full' }));

    expect(lastRpcAmounts().total_amount).toBe(EXPECTED_TOTAL);
    expect(lastRpcArgs().p_pilgrims_count).toBe(EXPECTED_PILGRIMS);
  });

  it.each([
    ['the trip override', [{ ...VISA_EXTRA, unit_price: TRIP_VISA_PRICE }], TRIP_VISA_PRICE],
    ['the organization extras without a trip override', null, ORG_VISA_PRICE],
  ])('prices an extra from %s', async (_label, tripExtras, expectedUnitPrice) => {
    fixtures.roomTypeCounts = CARD_240_ROOM_TYPE_COUNTS;
    fixtures.orgSettings = {
      ...fixtures.orgSettings,
      persons_config: CARD_240_PERSON_TYPES,
      extras_config: [{ ...VISA_EXTRA, unit_price: ORG_VISA_PRICE }],
    };
    fixtures.tripSettings = { ...fixtures.tripSettings, extras_config_override: tripExtras };
    const { createBooking } = await importService();

    await createBooking(
      card240Params({ extras_selection: [{ extra_code: 'visum', quantity: 2 }] }),
    );

    const extras = lastRpcArgs().p_extras_selection as Array<Record<string, unknown>>;
    expect(extras[0]).toMatchObject({ unit_price: expectedUnitPrice, quantity: 2 });
  });

  it('takes the trip payment providers over the organization default', async () => {
    fixtures.tripSettings = { ...fixtures.tripSettings, payment_providers: { cash: true } };

    expect(await refusalCodeOf(baseParams({ payment_provider: 'ideal' }))).toBe(
      'PAYMENT_METHOD_UNAVAILABLE',
    );
  });

  it('refuses a trip without a settings row', async () => {
    fixtures.tripSettings = null;

    expect(await refusalCodeOf(baseParams())).toBe('TRIP_NOT_BOOKABLE');
  });

  it('books with the defaults when the organization has no settings row', async () => {
    fixtures.orgSettings = null;
    fixtures.tripSettings = { ...fixtures.tripSettings, payment_providers: { ideal: true } };
    const { createBooking } = await importService();

    await createBooking(baseParams());

    expect(lastRpcAmounts()).toMatchObject({ total_amount: 1500, deposit_amount: null });
  });

  it('refuses a trip of another organization before reading any settings', async () => {
    fixtures.trip = null;

    expect(await refusalCodeOf(baseParams())).toBe('TRIP_NOT_BOOKABLE');
    expect(tablesRead()).toEqual(['trips']);
  });
});

const SETTINGS_TABLES = ['organization_booking_settings', 'trip_booking_settings'];

describe('createBooking settings reads (load-gate PR 8)', () => {
  it('reads one organization-settings row, one trip-settings row and the trip once', async () => {
    const { createBooking } = await importService();

    await createBooking(baseParams());

    const reads = tablesRead();
    expect(reads.filter((table) => SETTINGS_TABLES.includes(table)).sort()).toEqual(
      SETTINGS_TABLES,
    );
    expect(reads.filter((table) => table === 'trips')).toHaveLength(1);
  });

  it.each(SETTINGS_TABLES)(
    'throws instead of booking with defaults when %s cannot be read',
    async (table) => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      readErrors[table] = { message: 'connection refused' };
      const { createBooking } = await importService();
      const { BookingRpcError } = await import('@/lib/services/booking/booking-errors');

      await expect(createBooking(baseParams())).rejects.toBeInstanceOf(BookingRpcError);
      expect(supersedeMock).not.toHaveBeenCalled();
      expect(createRpcCalls()).toHaveLength(0);
    },
  );
});

// --- UC-CHAOS-003 / UC-CHAOS-030 ----------------------------------------------

const IDEMPOTENCY_KEY = '55555555-5555-4555-8555-555555555555';

describe('createBooking idempotency key (UC-CHAOS-003)', () => {
  it('passes the key to the create RPC', async () => {
    const { createBooking } = await importService();

    await createBooking(baseParams(), { idempotencyKey: IDEMPOTENCY_KEY });

    expect(lastRpcArgs().p_idempotency_key).toBe(IDEMPOTENCY_KEY);
  });

  it('sends no key when the request has none', async () => {
    const { createBooking } = await importService();

    await createBooking(baseParams());

    expect(lastRpcArgs().p_idempotency_key).toBeNull();
  });

  it('answers a repeated key with the first booking, without superseding or creating', async () => {
    replayRpcResult = { data: [{ ...RPC_SUCCESS_ROW, booking_id: 'bk-first' }], error: null };
    const { createBooking } = await importService();

    const result = await createBooking(baseParams(), { idempotencyKey: IDEMPOTENCY_KEY });

    expect(result.booking.id).toBe('bk-first');
    expect(supersedeMock).not.toHaveBeenCalled();
    expect(createRpcCalls()).toHaveLength(0);
    const replay = rpcMock.mock.calls.find(([procedure]) => procedure === 'booking_create_replay');
    expect(replay?.[1]).toEqual({
      p_organization_id: 'org-1',
      p_trip_id: 'trip-1',
      p_idempotency_key: IDEMPOTENCY_KEY,
    });
  });
});

// UC-PLAT-879: five parallel requests with one key must give one booking. A twin may
// commit its booking while this request is still being checked; superseding that
// booking would free the key in rpc_create_public_booking and a second booking
// would follow. The supersede step must know the key to leave that booking alone.
describe('createBooking supersede with an idempotency key (UC-PLAT-879)', () => {
  it('tells the supersede step which key the request carries', async () => {
    const { createBooking } = await importService();

    await createBooking(baseParams(), { idempotencyKey: IDEMPOTENCY_KEY });

    expect(supersedeMock).toHaveBeenCalledWith({
      organizationId: 'org-1',
      tripId: 'trip-1',
      email: 'fatima@example.com',
      idempotencyKey: IDEMPOTENCY_KEY,
    });
  });
});

describe('createBooking room capacity (UC-CHAOS-030)', () => {
  it('turns TRIP_SOLD_OUT from the database into the sold-out refusal', async () => {
    rpcResult = { data: null, error: { message: 'TRIP_SOLD_OUT: trip trip-1 has no place left' } };
    const { createBooking } = await importService();

    await expect(createBooking(baseParams())).rejects.toMatchObject({ code: 'TRIP_SOLD_OUT' });
  });

  it('turns ROOM_FULL from the database into the room-full refusal', async () => {
    rpcResult = { data: null, error: { message: 'ROOM_FULL: room type x has no place left' } };
    const { createBooking } = await importService();

    await expect(createBooking(baseParams())).rejects.toMatchObject({ code: 'ROOM_FULL' });
  });
});

// Card #756: the site API quote prices through the same two steps create runs.
describe('loadBookableContext + priceBookingSelections (shared pricing path)', () => {
  beforeEach(() => {
    fixtures.roomTypeCounts = CARD_240_ROOM_TYPE_COUNTS;
    fixtures.orgSettings = {
      ...fixtures.orgSettings,
      persons_config: CARD_240_PERSON_TYPES,
      deposit_enabled_default: true,
      deposit_percentage_default: 25,
    };
  });

  it('prices exactly the amounts create stores', async () => {
    const { createBooking, loadBookableContext, priceBookingSelections } = await importService();
    const params = card240Params();

    const context = await loadBookableContext(params);
    const pricing = await priceBookingSelections(params, context);
    await createBooking(params);

    expect({
      rooms_amount: pricing.priced.roomsAmount,
      persons_amount: pricing.priced.personsAmount,
      persons_discount_amount: pricing.priced.personsDiscountAmount,
      extras_amount: pricing.priced.extrasAmount,
      total_amount: pricing.priced.totalAmount,
      deposit_amount: pricing.priced.depositAmount,
    }).toEqual(lastRpcAmounts());
    expect(pricing.pilgrimsCount).toBe(lastRpcArgs().p_pilgrims_count);
  });

  it('refuses a non-bookable trip before reading any room price', async () => {
    fixtures.tripSettings = { ...fixtures.tripSettings, trip_is_bookable: false };
    const { loadBookableContext } = await importService();

    await expect(loadBookableContext(card240Params())).rejects.toMatchObject({
      code: 'TRIP_NOT_BOOKABLE',
    });
    expect(fromMock.mock.calls.map(([table]) => table)).not.toContain('room_type_counts');
  });
});

describe('priceBookingSelections payment method check (card #756 quote)', () => {
  it('checks the payment method unless told not to', async () => {
    const { loadBookableContext, priceBookingSelections } = await importService();
    const params = baseParams({ payment_provider: 'bitcoin' });
    const context = await loadBookableContext(params);

    await expect(priceBookingSelections(params, context)).rejects.toMatchObject({
      code: 'PAYMENT_METHOD_UNAVAILABLE',
    });
    const priced = await priceBookingSelections(params, context, { checkPaymentMethod: false });
    expect(priced.priced.totalAmount * 100).toBe(BASE_TOTAL_CENTS);
  });
});

// Card #756: the total a site API quote answers is exactly the total booking
// create accepts as expected_total_cents, with and without a discount code.
describe('site API quote equals booking create', () => {
  async function quoteOf(params: CreateBookingParams, discountCode?: string) {
    const { quoteSiteBooking } = await import('@/lib/services/sites/site-quote');
    const { dutchText } = await import('@/lib/i18n/dutch-text');
    return quoteSiteBooking({
      organizationId: params.organization_id,
      tripId: params.trip_id,
      request: {
        travelers: params.travelers ?? {},
        room_selection: params.room_selection,
        extras_selection: [],
        payment_method: params.payment_method as 'full' | 'deposit',
        payment_provider: params.payment_provider as 'ideal',
        discount_code: discountCode,
      },
      language: { locale: 'nl', translate: dutchText() },
    });
  }

  it('quotes the total create accepts and refuses one cent off with PRICE_CHANGED', async () => {
    const { createBooking } = await importService();
    const params = baseParams();

    const quote = await quoteOf(params);

    expect(quote.total_cents).toBe(BASE_TOTAL_CENTS);
    await expect(
      createBooking({ ...params, expected_total_cents: quote.total_cents + 1 }),
    ).rejects.toMatchObject({
      code: 'PRICE_CHANGED',
      extra: { new_total_cents: quote.total_cents },
    });
    expect(await refusalCodeOf({ ...params, expected_total_cents: quote.total_cents })).toBeNull();
  });

  it('quotes a discount code to the total create books with its code id', async () => {
    fixtures.discountCode = fixedDiscountCode(TEN_PERCENT, { discount_type: 'percentage' });
    applyDiscountCents(TEN_PERCENT_AMOUNT * 100);
    const params = baseParams();

    const quote = await quoteOf(params, 'ZOMER');

    expect(quote.discount).toEqual({
      code_id: DISCOUNT_CODE_ID,
      amount_cents: TEN_PERCENT_AMOUNT * 100,
    });
    expect(quote.total_cents).toBe(TEN_PERCENT_TOTAL_CENTS);
    expect(quote.subtotal_cents - quote.promo_discount_cents).toBe(quote.total_cents);
    const booked = {
      ...params,
      discount_code_id:
        quote.discount && 'code_id' in quote.discount ? quote.discount.code_id : null,
    };
    expect(await refusalCodeOf({ ...booked, expected_total_cents: quote.total_cents })).toBeNull();
  });
});

const OVER_THE_LIMIT = 3;
const SUITCASES = 4;

describe('createBooking extra limits (card #795)', () => {
  const travelers = { Volwassenen: 2 };
  const rooms = [{ room_type_count_id: 'rtc-1', quantity: 2 }];
  const params = (quantity: number, code: string) =>
    baseParams({
      travelers,
      room_selection: rooms as CreateBookingParams['room_selection'],
      extras_selection: [{ extra_code: code, quantity }],
      pilgrims_count: 2,
    });

  beforeEach(() => {
    fixtures.orgSettings = {
      ...fixtures.orgSettings,
      extras_config: [
        { code: 'dinner', name: 'Diner', category: 'dinner', unit_price: 10 },
        { code: 'case', name: 'Koffer', category: 'baggage', unit_price: 20 },
      ],
    };
  });

  it('refuses more than max x persons before writing anything', async () => {
    const { createBooking } = await importService();

    await expect(createBooking(params(OVER_THE_LIMIT, 'dinner'))).rejects.toMatchObject({
      code: 'EXTRA_QUANTITY_EXCEEDED',
    });
    expect(supersedeMock).not.toHaveBeenCalled();
  });

  it('adds the quantities of repeated lines of one extra', async () => {
    const { createBooking } = await importService();
    const repeated = params(2, 'dinner');
    repeated.extras_selection = [
      { extra_code: 'dinner', quantity: 2 },
      { extra_code: 'dinner', quantity: 1 },
    ];

    await expect(createBooking(repeated)).rejects.toMatchObject({
      code: 'EXTRA_QUANTITY_EXCEEDED',
    });
  });

  it('books an unlimited extra and records the maximum on every line', async () => {
    const { createBooking } = await importService();

    await createBooking(params(SUITCASES, 'case'));

    const args = rpcMock.mock.calls.at(-1)?.[1];
    expect(args?.p_extras_selection).toMatchObject([{ quantity: SUITCASES, max_per_person: null }]);
  });
});

// --- Card #802: hotel upgrades -----------------------------------------------

const UPGRADE_EXTRA = {
  name: 'Upgrade',
  category: 'hotel_upgrade',
  trip_accommodation_id: 'acc-address',
  price_per_person: 600,
};
const SECOND_UPGRADE_EXTRA = { ...UPGRADE_EXTRA, name: 'Upgrade plus' };

function familyWithBaby(extras: Array<{ name: string; quantity: number }>) {
  return baseParams({
    travelers: { Volwassenen: 2, "Baby's": 1 },
    room_selection: [{ room_type_count_id: 'rtc-1', room_type_label: 'Dubbel', quantity: 2 }],
    extras_selection: extras,
  } as Partial<CreateBookingParams>);
}

describe('createBooking with a hotel upgrade (card #802)', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    fixtures.orgSettings = {
      ...fixtures.orgSettings,
      extras_config: [UPGRADE_EXTRA, SECOND_UPGRADE_EXTRA],
    };
  });

  it('books one upgrade per person with a bed', async () => {
    expect(await refusalCodeOf(familyWithBaby([{ name: 'Upgrade', quantity: 2 }]))).toBeNull();
  });

  it('refuses an upgrade for the baby, although the booking has three persons', async () => {
    expect(await refusalCodeOf(familyWithBaby([{ name: 'Upgrade', quantity: 3 }]))).toBe(
      'EXTRA_QUANTITY_EXCEEDED',
    );
    expect(createRpcCalls()).toHaveLength(0);
  });

  it('adds up two upgrade extras of the same hotel', async () => {
    const extras = [
      { name: 'Upgrade', quantity: 2 },
      { name: 'Upgrade plus', quantity: 1 },
    ];

    expect(await refusalCodeOf(familyWithBaby(extras))).toBe('EXTRA_QUANTITY_EXCEEDED');
  });

  it('adds up the upgrades of two upgrade hotels of one stay', async () => {
    fixtures.orgSettings = {
      ...fixtures.orgSettings,
      extras_config: [
        UPGRADE_EXTRA,
        { ...SECOND_UPGRADE_EXTRA, trip_accommodation_id: 'acc-fairmont' },
      ],
    };
    const extras = [
      { name: 'Upgrade', quantity: 2 },
      { name: 'Upgrade plus', quantity: 1 },
    ];

    expect(await refusalCodeOf(familyWithBaby(extras))).toBe('EXTRA_QUANTITY_EXCEEDED');
  });

  it('refuses an upgrade without a linked hotel as unavailable', async () => {
    fixtures.orgSettings = {
      ...fixtures.orgSettings,
      extras_config: [{ ...UPGRADE_EXTRA, trip_accommodation_id: null }],
    };

    expect(await refusalCodeOf(familyWithBaby([{ name: 'Upgrade', quantity: 1 }]))).not.toBeNull();
    expect(createRpcCalls()).toHaveLength(0);
  });

  it('refuses a room type of the upgrade hotel itself', async () => {
    fixtures.roomTypeCounts = [
      {
        ...fixtures.roomTypeCounts[0],
        trip_accommodations: { upgrade_of_id: 'acc-voco' },
      },
    ];

    expect(await refusalCodeOf(baseParams())).toBe('ROOM_NOT_BOOKABLE');
  });
});

// --- Card #811: a hotel upgrade is for the whole booking ---------------------

const WHOLE_BOOKING = 'HOTEL_UPGRADE_WHOLE_BOOKING';
const THREE_BEDS = 3;

// 2 adults and 1 child with a bed, 1 baby without one: 3 persons with a bed.
function threeBedsWithBaby(extras: Array<{ name: string; quantity: number }>) {
  return baseParams({
    travelers: { Volwassenen: 2, Kinderen: 1, "Baby's": 1 },
    room_selection: [
      { room_type_count_id: 'rtc-1', room_type_label: 'Drie', quantity: THREE_BEDS },
    ],
    extras_selection: extras,
  } as Partial<CreateBookingParams>);
}

describe('createBooking with a hotel upgrade for the whole booking (card #811)', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    fixtures.orgSettings = {
      ...fixtures.orgSettings,
      extras_config: [UPGRADE_EXTRA, SECOND_UPGRADE_EXTRA],
    };
  });

  it.each([1, 2])('refuses %i upgrades for 3 persons with a bed', async (quantity) => {
    const params = threeBedsWithBaby([{ name: 'Upgrade', quantity }]);

    expect(await refusalCodeOf(params)).toBe(WHOLE_BOOKING);
    expect(createRpcCalls()).toHaveLength(0);
  });

  it.each([0, THREE_BEDS])('books %i upgrades for 3 persons with a bed', async (quantity) => {
    const params = threeBedsWithBaby([{ name: 'Upgrade', quantity }]);

    expect(await refusalCodeOf(params)).toBeNull();
  });

  it('adds up the lines of one upgrade before it checks them', async () => {
    const lines = [
      { name: 'Upgrade', quantity: 2 },
      { name: 'Upgrade', quantity: 1 },
    ];

    expect(await refusalCodeOf(threeBedsWithBaby(lines))).toBeNull();
    expect(await refusalCodeOf(threeBedsWithBaby(lines.slice(0, 1)))).toBe(WHOLE_BOOKING);
  });

  it('refuses one person with a bed of two, whatever the baby does', async () => {
    expect(await refusalCodeOf(familyWithBaby([{ name: 'Upgrade', quantity: 1 }]))).toBe(
      WHOLE_BOOKING,
    );
  });

  it('keeps the maximum refusal for a quantity above the persons with a bed', async () => {
    const params = threeBedsWithBaby([{ name: 'Upgrade', quantity: THREE_BEDS + 1 }]);

    expect(await refusalCodeOf(params)).toBe('EXTRA_QUANTITY_EXCEEDED');
  });

  it('refuses a second upgrade hotel of the same stay next to the first', async () => {
    const both = [
      { name: 'Upgrade', quantity: THREE_BEDS },
      { name: 'Upgrade plus', quantity: THREE_BEDS },
    ];
    fixtures.orgSettings = {
      ...fixtures.orgSettings,
      extras_config: [
        UPGRADE_EXTRA,
        { ...SECOND_UPGRADE_EXTRA, trip_accommodation_id: 'acc-fairmont' },
      ],
    };

    expect(await refusalCodeOf(threeBedsWithBaby(both))).toBe('EXTRA_QUANTITY_EXCEEDED');
  });

  it('leaves the quantity of another extra alone', async () => {
    fixtures.orgSettings = {
      ...fixtures.orgSettings,
      extras_config: [UPGRADE_EXTRA, { code: 'case', name: 'Koffer', category: 'baggage' }],
    };
    const params = threeBedsWithBaby([
      { name: 'Upgrade', quantity: THREE_BEDS },
      { name: 'Koffer', quantity: 1 },
    ]);

    expect(await refusalCodeOf(params)).toBeNull();
  });
});

// --- Card #802 review: one line, one extra -----------------------------------

const DINNER = { id: 'extra-dinner', code: 'dinner', name: 'Diner', category: 'dinner' };
const DINNER_PRICE = 10;
const CASE_PRICE = 20;
const WATER_PRICE = 5;
const PRICED_EXTRAS = [
  { ...DINNER, unit_price: DINNER_PRICE },
  { id: 'extra-case', code: 'case', name: 'Koffer', category: 'baggage', unit_price: CASE_PRICE },
  { ...UPGRADE_EXTRA, id: 'extra-upgrade' },
  { ...UPGRADE_EXTRA, id: 'extra-old', code: 'old', name: 'Oude upgrade', is_active: false },
  { id: 'extra-water', name: 'Water', category: 'other', unit_price: WATER_PRICE },
];

function oneTraveller(line: Record<string, unknown>) {
  return baseParams({ extras_selection: [{ quantity: 1, ...line }] });
}

function bookedExtras() {
  return createRpcCalls().at(-1)?.[1].p_extras_selection;
}

describe('createBooking resolves each extra line to one extra', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    fixtures.orgSettings = { ...fixtures.orgSettings, extras_config: PRICED_EXTRAS };
  });

  it.each([
    ['the id of the upgrade with the name of a cheap extra', 'extra-upgrade', 'Diner'],
    ['the id of a limited extra with the name of an unlimited one', 'extra-dinner', 'Koffer'],
    ['the code of one extra with the name of another', 'dinner', 'Koffer'],
    ['the id of an inactive upgrade with the name of a cheap extra', 'extra-old', 'Diner'],
  ])('refuses %s', async (_case, code, name) => {
    expect(await refusalCodeOf(oneTraveller({ extra_code: code, name }))).toBe(
      'EXTRA_LINE_MISMATCH',
    );
    expect(createRpcCalls()).toHaveLength(0);
  });

  it.each([
    ['name', { name: 'Oude upgrade' }],
    ['id', { extra_code: 'extra-old' }],
    ['code', { extra_code: 'old' }],
  ])('never books an inactive extra by its %s', async (_key, line) => {
    const { createBooking } = await importService();

    await expect(createBooking(oneTraveller(line))).rejects.toMatchObject({
      localized: { key: 'public.apiMessages.extraUnavailable' },
    });
    expect(createRpcCalls()).toHaveLength(0);
  });

  it.each([
    ['its code', { extra_code: 'dinner' }, 'dinner', DINNER_PRICE],
    ['its id', { extra_code: 'extra-dinner' }, 'dinner', DINNER_PRICE],
    ['its name as code', { extra_code: 'Diner' }, 'dinner', DINNER_PRICE],
    ['its name only', { name: 'diner ' }, 'dinner', DINNER_PRICE],
    ['code and name', { extra_code: 'case', name: 'Koffer' }, 'case', CASE_PRICE],
    ['an outdated code and its name', { extra_code: 'gone', name: 'Koffer' }, 'case', CASE_PRICE],
    ['the id of an extra without a code', { extra_code: 'extra-water' }, 'Water', WATER_PRICE],
    ['the name of an extra without a code', { extra_code: 'Water' }, 'Water', WATER_PRICE],
  ])('prices a line with %s and sends the own code', async (_case, line, code, price) => {
    expect(await refusalCodeOf(oneTraveller(line))).toBeNull();
    expect(bookedExtras()).toMatchObject([{ extra_code: code, unit_price: price }]);
  });

  it('counts a line sent by id against the maximum of its extra', async () => {
    const params = oneTraveller({ extra_code: 'extra-dinner', quantity: 2 });

    expect(await refusalCodeOf(params)).toBe('EXTRA_QUANTITY_EXCEEDED');
  });

  it('counts an upgrade sent by id against the persons with a bed', async () => {
    const params = familyWithBaby([]);
    params.extras_selection = [{ extra_code: 'extra-upgrade', quantity: 3 }];

    expect(await refusalCodeOf(params)).toBe('EXTRA_QUANTITY_EXCEEDED');
  });

  it('sends the id when two extras share a name and have no code', async () => {
    const twin = { id: 'extra-water-2', name: 'Water', category: 'other', unit_price: 8 };
    fixtures.orgSettings = { ...fixtures.orgSettings, extras_config: [...PRICED_EXTRAS, twin] };

    expect(await refusalCodeOf(oneTraveller({ extra_code: 'extra-water-2' }))).toBeNull();
    expect(bookedExtras()).toMatchObject([{ extra_code: 'extra-water-2', unit_price: 8 }]);
  });
});

describe('createBooking follows the database on an extra line', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    fixtures.orgSettings = { ...fixtures.orgSettings, extras_config: PRICED_EXTRAS };
  });

  it('takes the extra that both the code and the name point at', async () => {
    const twin = { id: 'dinner', code: 'late', name: 'Avondeten', unit_price: CASE_PRICE };
    fixtures.orgSettings = { ...fixtures.orgSettings, extras_config: [...PRICED_EXTRAS, twin] };

    expect(
      await refusalCodeOf(oneTraveller({ extra_code: 'dinner', name: 'Avondeten' })),
    ).toBeNull();
    expect(bookedExtras()).toMatchObject([{ extra_code: 'late', unit_price: CASE_PRICE }]);
  });

  it.each(['EXTRA_LINE_MISMATCH', 'EXTRA_NOT_AVAILABLE'])(
    'passes on the database refusal %s',
    async (code) => {
      rpcResult = { data: null, error: { message: code } };

      expect(await refusalCodeOf(oneTraveller({ extra_code: 'dinner' }))).toBe(code);
    },
  );
});
