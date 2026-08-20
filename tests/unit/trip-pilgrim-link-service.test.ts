import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ORG_ID = '00000000-0000-0000-0000-0000000000aa';
const TRIP_ID = '00000000-0000-0000-0000-00000000aaaa';
const PILGRIM_ID = '00000000-0000-0000-0000-00000000bbbb';

let insertedPayload: Record<string, unknown> | null = null;
let pilgrimOrgId: string = ORG_ID;

function makeTripsChain() {
  return {
    select: () => ({
      eq: () => ({
        single: async () => ({ data: { organization_id: ORG_ID }, error: null }),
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
          single: async () => ({ data: { id: 'link-1', ...payload }, error: null }),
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
        maybeSingle: async () => ({ data: { organization_id: pilgrimOrgId }, error: null }),
        // single backs fetchPilgrimAuthUserId — no auth_user_id → activateAfterLink bails (non-critical).
        single: async () => ({ data: null, error: null }),
      }),
    }),
  };
}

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
      throw new Error(`Unexpected table: ${table}`);
    },
  })),
}));

vi.mock('@/lib/services/trip/trip-auth-guard', () => ({
  guardOrganizerOrAdmin: vi.fn(async () => ({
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
  pilgrimOrgId = ORG_ID;
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('addPilgrimToTrip', () => {
  it('inserts room_type_booked and co_bookers_together: false', async () => {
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
    });
    expect(result.linkData).toBeTruthy();
  });

  it('rejects a pilgrim from a different org without inserting', async () => {
    pilgrimOrgId = '00000000-0000-0000-0000-0000000000cc';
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
});
