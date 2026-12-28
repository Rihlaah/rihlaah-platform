import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ORG_ID = '00000000-0000-0000-0000-0000000000aa';
const TRIP_ID = '00000000-0000-0000-0000-00000000aaaa';
const PILGRIM_ID = '00000000-0000-0000-0000-00000000bbbb';

let insertedPayload: Record<string, unknown> | null = null;
let insertError: { code: string; message: string } | null = null;

interface PilgrimRecordFixture {
  organization_id: string;
  auth_user_id: string | null;
  email: string | null;
  first_name: string | null;
}

let pilgrimRecord: PilgrimRecordFixture = {
  organization_id: ORG_ID,
  auth_user_id: null,
  email: null,
  first_name: null,
};

let tripBookings: { booking_number: string; booking_status: string; created_at: string }[] = [];

function makeBookingPilgrimsChain() {
  const chain = {
    select: () => chain,
    eq: () => chain,
    then: (resolve: (result: unknown) => void) =>
      resolve({ data: tripBookings.map((booking) => ({ booking })), error: null }),
  };
  return chain;
}

function makeTripsChain() {
  return {
    select: () => ({
      eq: () => ({
        single: async () => ({
          data: {
            organization_id: ORG_ID,
            trip_name: 'Umrah Reis',
            start_date: '2026-03-12',
            end_date: '2026-03-22',
          },
          error: null,
        }),
      }),
    }),
  };
}

function makeTripPilgrimsChain() {
  return {
    insert: (payload: Record<string, unknown>) => {
      insertedPayload = payload;
      return {
        select: () => ({
          single: async () =>
            insertError
              ? { data: null, error: insertError }
              : { data: { id: 'link-1', ...payload }, error: null },
        }),
      };
    },
  };
}

function makePilgrimsChain() {
  return {
    select: () => ({
      eq: () => ({
        // maybeSingle backs the pilgrimBelongsToOrg tenant check.
        maybeSingle: async () => ({
          data: { organization_id: pilgrimRecord.organization_id },
          error: null,
        }),
      }),
    }),
  };
}

const startAccessMock = vi.fn();
vi.mock('@/lib/services/app-access/start-app-access', () => ({
  startAppAccessSafely: (input: unknown) => startAccessMock(input),
}));
const rpcMock = vi.fn(async () => ({ data: null, error: null }));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: vi.fn(() => ({
    from: (table: string) => {
      if (table === 'trips') {
        return makeTripsChain();
      }
      if (table === 'trip_pilgrims') {
        return makeTripPilgrimsChain();
      }
      if (table === 'pilgrims') {
        return makePilgrimsChain();
      }
      if (table === 'booking_pilgrims') {
        return makeBookingPilgrimsChain();
      }
      throw new Error(`Unexpected table: ${table}`);
    },
    rpc: rpcMock,
  })),
}));

vi.mock('@/lib/services/trip/trip-auth-guard', () => ({
  guardOrganizer: vi.fn(async () => ({
    user: {
      authUserId: 'auth-1',
      dbUserId: 'user-1',
      role: ['organizer'],
      organizationId: ORG_ID,
    },
    error: null,
    status: 200,
  })),
  isOrganizerFromDifferentOrg: vi.fn(() => false),
}));

beforeEach(() => {
  insertedPayload = null;
  insertError = null;
  pilgrimRecord = {
    organization_id: ORG_ID,
    auth_user_id: null,
    email: null,
    first_name: null,
  };
  tripBookings = [];
  startAccessMock.mockResolvedValue({ statuses: [], withoutAccountPages: new Set() });
});

afterEach(() => {
  vi.clearAllMocks();
});

const PARAMS = {
  authHeader: 'Bearer test-token',
  tripId: TRIP_ID,
  pilgrimId: PILGRIM_ID,
  roomTypeBooked: '3-persoons',
};

describe('addPilgrimToTrip', () => {
  it('reports a Dutch conflict instead of throwing when the pilgrim is already linked', async () => {
    insertError = { code: '23505', message: 'duplicate key value violates unique constraint' };
    const { addPilgrimToTrip } = await import('@/lib/services/trip/trip-pilgrim-link-service');

    const result = await addPilgrimToTrip({
      authHeader: 'Bearer test-token',
      tripId: TRIP_ID,
      pilgrimId: PILGRIM_ID,
      roomTypeBooked: '3-persoons',
    });

    expect(result.conflictError).toBe('Pelgrim is al gekoppeld aan deze reis');
    expect(result.linkData).toBeUndefined();
  });

  it('answers a Dutch not-found message for a pilgrim of another organization', async () => {
    pilgrimRecord = { ...pilgrimRecord, organization_id: '00000000-0000-0000-0000-0000000000cc' };
    const { addPilgrimToTrip } = await import('@/lib/services/trip/trip-pilgrim-link-service');

    const result = await addPilgrimToTrip({
      authHeader: 'Bearer test-token',
      tripId: TRIP_ID,
      pilgrimId: PILGRIM_ID,
      roomTypeBooked: '3-persoons',
    });

    expect(result.notFoundError).toBe('Pelgrim niet gevonden');
  });

  it("stores the booking number of the pilgrim's booking on the trip", async () => {
    tripBookings = [
      { booking_number: 'umrah-2026625', booking_status: 'confirmed', created_at: '2026-10-29' },
    ];
    const { addPilgrimToTrip } = await import('@/lib/services/trip/trip-pilgrim-link-service');

    await addPilgrimToTrip({
      authHeader: 'Bearer test-token',
      tripId: TRIP_ID,
      pilgrimId: PILGRIM_ID,
      roomTypeBooked: '3-persoons',
    });

    expect(insertedPayload?.booking_number).toBe('umrah-2026625');
  });

  it('inserts room_type_booked, co_bookers_together: false and no booking number without a booking', async () => {
    const { addPilgrimToTrip } = await import('@/lib/services/trip/trip-pilgrim-link-service');

    const result = await addPilgrimToTrip({
      authHeader: 'Bearer test-token',
      tripId: TRIP_ID,
      pilgrimId: PILGRIM_ID,
      roomTypeBooked: '3-persoons',
    });

    expect(insertedPayload).toEqual({
      trip_id: TRIP_ID,
      pilgrim_id: PILGRIM_ID,
      room_type_booked: '3-persoons',
      co_bookers_together: false,
      booking_number: null,
    });
    expect(result.linkData).toBeTruthy();
  });

  it('rejects a pilgrim from a different org without inserting', async () => {
    pilgrimRecord = { ...pilgrimRecord, organization_id: '00000000-0000-0000-0000-0000000000cc' };
    const { addPilgrimToTrip } = await import('@/lib/services/trip/trip-pilgrim-link-service');

    const result = await addPilgrimToTrip({
      authHeader: 'Bearer test-token',
      tripId: TRIP_ID,
      pilgrimId: PILGRIM_ID,
      roomTypeBooked: '3-persoons',
    });

    expect(result.notFoundError).toBeTruthy();
    expect(insertedPayload).toBeNull();
  });

  it('starts the access rule for the trip, and only reports on this pilgrim (card #826)', async () => {
    const { addPilgrimToTrip } = await import('@/lib/services/trip/trip-pilgrim-link-service');

    await addPilgrimToTrip(PARAMS);

    expect(startAccessMock.mock.calls).toEqual([
      [{ organizationId: ORG_ID, scope: { tripId: TRIP_ID }, pilgrimIds: [PILGRIM_ID] }],
    ]);
  });

  it('starts nothing when the pilgrim was not added', async () => {
    insertError = { code: '23505', message: 'duplicate key value violates unique constraint' };
    const { addPilgrimToTrip } = await import('@/lib/services/trip/trip-pilgrim-link-service');

    await addPilgrimToTrip(PARAMS);

    expect(startAccessMock).not.toHaveBeenCalled();
  });

  it.each([
    ['the start failed', null],
    ['the mail goes out', { statuses: [], withoutAccountPages: new Set() }],
  ])('says nothing about account pages when %s', async (_label, started) => {
    startAccessMock.mockResolvedValue(started);
    const { addPilgrimToTrip } = await import('@/lib/services/trip/trip-pilgrim-link-service');

    const result = await addPilgrimToTrip(PARAMS);

    expect(result.linkData).toBeDefined();
    expect(result).not.toHaveProperty('accountPagesMissing');
  });

  it('tells the caller when the app has no account pages (card #819)', async () => {
    startAccessMock.mockResolvedValue({
      statuses: [],
      withoutAccountPages: new Set([PILGRIM_ID]),
    });
    const { addPilgrimToTrip } = await import('@/lib/services/trip/trip-pilgrim-link-service');

    const result = await addPilgrimToTrip(PARAMS);

    expect(result.linkData).toBeDefined();
    expect(result.accountPagesMissing).toBe(true);
  });
});

describe('addPilgrimToTrip for a company with a disabled app (card #819)', () => {
  it('throws the disabled app when the database refuses the link', async () => {
    insertError = { code: '23514', message: 'app_disabled' };
    const { addPilgrimToTrip } = await import('@/lib/services/trip/trip-pilgrim-link-service');
    const { AppDisabledError } = await import('@/lib/auth/app-disabled');

    await expect(
      addPilgrimToTrip({
        authHeader: 'Bearer test-token',
        tripId: TRIP_ID,
        pilgrimId: PILGRIM_ID,
        roomTypeBooked: '3-persoons',
      }),
    ).rejects.toBeInstanceOf(AppDisabledError);
  });
});
