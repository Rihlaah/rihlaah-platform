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

let userStatus = 'active';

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
        // single backs both fetchPilgrimAuthUserId and fetchPilgrimDetails —
        // a null auth_user_id means activateAfterLink bails (non-critical).
        single: async () => ({
          data: pilgrimRecord.auth_user_id ? pilgrimRecord : null,
          error: null,
        }),
      }),
    }),
  };
}

interface UsersChainNode {
  single: () => Promise<{ data: { id: string; status: string }; error: null }>;
  eq: () => UsersChainNode;
}

function makeUsersChain() {
  const node: UsersChainNode = {
    single: async () => ({ data: { id: 'user-1', status: userStatus }, error: null }),
    eq: () => node,
  };
  return { select: () => ({ eq: () => node }) };
}

const ACTIVATION_LINK = 'https://app.rihlaah.com/activeren?token=xyz';
const issueActivationLinkMock = vi.fn(async (_userId: string) => ({
  kind: 'issued' as const,
  link: ACTIVATION_LINK,
  expiresAt: '2026-12-10T00:00:00Z',
}));

vi.mock('@/lib/services/auth/account-activation-service', () => ({
  issueActivationLink: (userId: string) => issueActivationLinkMock(userId),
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
      if (table === 'users') {
        return makeUsersChain();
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

const brandingFixture = {
  companyName: 'Test Org',
  companyEmail: 'org@test.nl',
  companyPhone: '',
  logoUrl: '',
  buttonColor: '#000000',
  headerBackgroundColor: '#000000',
};
const getOrganizationBrandingMock = vi.fn(async (_organizationId: string) => ({
  branding: brandingFixture,
}));

vi.mock('@/lib/actions/branding', () => ({
  getOrganizationBranding: (organizationId: string) => getOrganizationBrandingMock(organizationId),
}));

const sendBrandedActivationEmailMock = vi.fn(async (_params: unknown) => ({
  success: true,
  data: {},
}));

vi.mock('@/lib/email/account-activation', () => ({
  sendBrandedActivationEmail: (params: unknown) => sendBrandedActivationEmailMock(params),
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
  userStatus = 'active';
  tripBookings = [];
});

afterEach(() => {
  vi.clearAllMocks();
});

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

  it('sends the pilgrim activation email with the trip name, trip dates and isOrganizer:false', async () => {
    pilgrimRecord = {
      organization_id: ORG_ID,
      auth_user_id: 'auth-1',
      email: 'pilgrim@test.nl',
      first_name: 'Amina',
    };

    const { addPilgrimToTrip } = await import('@/lib/services/trip/trip-pilgrim-link-service');

    await addPilgrimToTrip({
      authHeader: 'Bearer test-token',
      tripId: TRIP_ID,
      pilgrimId: PILGRIM_ID,
      roomTypeBooked: '3-persoons',
    });

    expect(sendBrandedActivationEmailMock).toHaveBeenCalledTimes(1);
    const call = sendBrandedActivationEmailMock.mock.calls[0]![0] as Record<string, unknown>;
    expect(call.to).toBe('pilgrim@test.nl');
    expect(call.tripName).toBe('Umrah Reis');
    expect(call.tripStartDate).toBe('12 maart 2026');
    expect(call.tripEndDate).toBe('22 maart 2026');
    expect(call.isOrganizer).toBe(false);
    expect(call.activationLink).toBe(ACTIVATION_LINK);
    expect(issueActivationLinkMock).toHaveBeenCalledWith('user-1');
  });

  it('skips the activation email (non-critical) when the user never went active', async () => {
    pilgrimRecord = {
      organization_id: ORG_ID,
      auth_user_id: 'auth-1',
      email: 'pilgrim@test.nl',
      first_name: 'Amina',
    };
    userStatus = 'pending';

    const { addPilgrimToTrip } = await import('@/lib/services/trip/trip-pilgrim-link-service');

    await addPilgrimToTrip({
      authHeader: 'Bearer test-token',
      tripId: TRIP_ID,
      pilgrimId: PILGRIM_ID,
      roomTypeBooked: '3-persoons',
    });

    expect(sendBrandedActivationEmailMock).not.toHaveBeenCalled();
  });
});

describe('addPilgrimToTrip when the app has no account pages (card #819)', () => {
  const PARAMS = {
    authHeader: 'Bearer test-token',
    tripId: TRIP_ID,
    pilgrimId: PILGRIM_ID,
    roomTypeBooked: '3-persoons',
  };

  beforeEach(() => {
    pilgrimRecord = {
      organization_id: ORG_ID,
      auth_user_id: 'auth-9',
      email: 'samira@example.test',
      first_name: 'Samira',
    };
  });

  it('adds the pilgrim, mails nothing and tells the caller', async () => {
    issueActivationLinkMock.mockResolvedValueOnce({
      kind: 'account_pages_missing',
      appId: 'demotravel',
    } as never);
    const { addPilgrimToTrip } = await import('@/lib/services/trip/trip-pilgrim-link-service');

    const result = await addPilgrimToTrip(PARAMS);

    expect(result.linkData).toBeDefined();
    expect(result.accountPagesMissing).toBe(true);
    expect(sendBrandedActivationEmailMock).not.toHaveBeenCalled();
  });

  it('says nothing about account pages when the mail went out', async () => {
    const { addPilgrimToTrip } = await import('@/lib/services/trip/trip-pilgrim-link-service');

    const result = await addPilgrimToTrip(PARAMS);

    expect(sendBrandedActivationEmailMock).toHaveBeenCalledTimes(1);
    expect(result).not.toHaveProperty('accountPagesMissing');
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
