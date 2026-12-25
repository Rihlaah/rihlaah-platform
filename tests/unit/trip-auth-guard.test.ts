import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

interface UserRow {
  login_app_id: string | null;
  status: string;
  id: string;
  role: string[];
  organization_id: string;
  auth_user_id: string;
}

let authUser: { id: string } | null = null;
let userRows: UserRow[] = [];
let tripOrganizationId: string | null = null;
let accommodationTripId: string | null = null;
// What `current_acting_org_id` answers for the caller's session (card #281).
let actingOrgRpcResult: { data: string | null; error: { code: string } | null } = {
  data: null,
  error: null,
};
const actingOrgRpc = vi.fn(async () => actingOrgRpcResult);

function makeUserSessionClient() {
  return {
    auth: {
      getUser: vi.fn(async () => ({ data: { user: authUser }, error: null })),
    },
    rpc: actingOrgRpc,
  };
}

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: vi.fn(async () => makeUserSessionClient()),
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => makeUserSessionClient()),
}));

function matchUserRows(filters: Record<string, unknown>): UserRow[] {
  return userRows.filter((row) =>
    Object.entries(filters).every(
      ([column, value]) => (row as unknown as Record<string, unknown>)[column] === value,
    ),
  );
}

function makeUsersChain() {
  const filters: Record<string, unknown> = {};
  const chain = {
    select: () => chain,
    eq: (column: string, value: unknown) => {
      filters[column] = value;
      return chain;
    },
    single: async () => {
      const matches = matchUserRows(filters);
      if (matches.length === 0) {
        return { data: null, error: { code: 'PGRST116', message: 'expected one row, got 0' } };
      }
      if (matches.length > 1) {
        return { data: null, error: { code: 'PGRST116', message: 'expected one row, got 2' } };
      }
      return { data: matches[0], error: null };
    },
    maybeSingle: async () => {
      const matches = matchUserRows(filters);
      if (matches.length === 0) {
        return { data: null, error: null };
      }
      if (matches.length > 1) {
        return { data: null, error: { code: 'PGRST116', message: 'expected one row, got 2' } };
      }
      return { data: matches[0], error: null };
    },
    // Awaiting the chain directly (no single/maybeSingle) returns all matches —
    // this backs fetchAllDbUserRows used by assertOrganizerSession.
    then: (resolve: (value: { data: UserRow[]; error: null }) => unknown) =>
      resolve({ data: matchUserRows(filters), error: null }),
  };
  return chain;
}

function makeTripsChain() {
  const filters: Record<string, unknown> = {};
  const chain = {
    select: () => chain,
    eq: (column: string, value: unknown) => {
      filters[column] = value;
      return chain;
    },
    single: async () => {
      if (tripOrganizationId === null) {
        return { data: null, error: { code: 'PGRST116', message: 'no row' } };
      }
      return { data: { organization_id: tripOrganizationId }, error: null };
    },
  };
  return chain;
}

function makeAccommodationsChain() {
  const chain = {
    select: () => chain,
    eq: () => chain,
    maybeSingle: async () => {
      if (accommodationTripId === null) {
        return { data: null, error: null };
      }
      return { data: { trip_id: accommodationTripId }, error: null };
    },
  };
  return chain;
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: vi.fn(() => ({
    from: (table: string) => {
      if (table === 'users') {
        return makeUsersChain();
      }
      if (table === 'trips') {
        return makeTripsChain();
      }
      if (table === 'trip_accommodations') {
        return makeAccommodationsChain();
      }
      throw new Error(`Unexpected table: ${table}`);
    },
  })),
}));

const TRIP_ID = '00000000-0000-0000-0000-00000000aaaa';
const AUTH_USER_ID = '00000000-0000-0000-0000-00000000bbbb';
const ORG_A = '00000000-0000-0000-0000-0000000000aa';
const ORG_B = '00000000-0000-0000-0000-0000000000bb';

beforeEach(() => {
  authUser = { id: AUTH_USER_ID };
  userRows = [];
  tripOrganizationId = null;
  accommodationTripId = null;
  actingOrgRpcResult = { data: null, error: null };
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('assertTripOwnership', () => {
  it('returns user for a multi-org organisator when the trip belongs to one of their orgs', async () => {
    const { assertTripOwnership } = await import('@/lib/services/trip/trip-auth-guard');
    userRows = [
      {
        id: 'user-row-a',
        role: ['organizer'],
        login_app_id: null,
        status: 'active',
        organization_id: ORG_A,
        auth_user_id: AUTH_USER_ID,
      },
      {
        id: 'user-row-b',
        role: ['organizer'],
        login_app_id: null,
        status: 'active',
        organization_id: ORG_B,
        auth_user_id: AUTH_USER_ID,
      },
    ];
    tripOrganizationId = ORG_A;

    const result = await assertTripOwnership(TRIP_ID);

    expect(result.organizationId).toBe(ORG_A);
    expect(result.dbUserId).toBe('user-row-a');
  });

  it('throws for a multi-org organisator when the trip is in an unrelated org', async () => {
    const { assertTripOwnership, TripNotFoundOrForbidden } =
      await import('@/lib/services/trip/trip-auth-guard');
    userRows = [
      {
        id: 'user-row-a',
        role: ['organizer'],
        login_app_id: null,
        status: 'active',
        organization_id: ORG_A,
        auth_user_id: AUTH_USER_ID,
      },
      {
        id: 'user-row-b',
        role: ['organizer'],
        login_app_id: null,
        status: 'active',
        organization_id: ORG_B,
        auth_user_id: AUTH_USER_ID,
      },
    ];
    const UNRELATED_ORG = '00000000-0000-0000-0000-0000000000cc';
    tripOrganizationId = UNRELATED_ORG;

    await expect(assertTripOwnership(TRIP_ID)).rejects.toBeInstanceOf(TripNotFoundOrForbidden);
  });

  it('returns user for a single-org organisator on a trip in their org', async () => {
    const { assertTripOwnership } = await import('@/lib/services/trip/trip-auth-guard');
    userRows = [
      {
        id: 'user-row-a',
        role: ['organizer'],
        login_app_id: null,
        status: 'active',
        organization_id: ORG_A,
        auth_user_id: AUTH_USER_ID,
      },
    ];
    tripOrganizationId = ORG_A;

    const result = await assertTripOwnership(TRIP_ID);

    expect(result.organizationId).toBe(ORG_A);
  });

  it('throws when there is no auth session', async () => {
    const { assertTripOwnership, TripNotFoundOrForbidden } =
      await import('@/lib/services/trip/trip-auth-guard');
    authUser = null;
    userRows = [];
    tripOrganizationId = ORG_A;

    await expect(assertTripOwnership(TRIP_ID)).rejects.toBeInstanceOf(TripNotFoundOrForbidden);
  });

  // Card #281: without an org grant an admin gets nothing on the platform.
  it('throws for an admin on a trip in another org', async () => {
    const { assertTripOwnership, TripNotFoundOrForbidden } =
      await import('@/lib/services/trip/trip-auth-guard');
    userRows = [
      {
        id: 'admin-row',
        role: ['admin'],
        login_app_id: null,
        status: 'active',
        organization_id: ORG_A,
        auth_user_id: AUTH_USER_ID,
      },
    ];
    tripOrganizationId = '00000000-0000-0000-0000-0000000000cc';

    await expect(assertTripOwnership(TRIP_ID)).rejects.toBeInstanceOf(TripNotFoundOrForbidden);
  });

  it('throws for an admin + organizer on a trip in their own org', async () => {
    const { assertTripOwnership, TripNotFoundOrForbidden } =
      await import('@/lib/services/trip/trip-auth-guard');
    userRows = [
      {
        id: 'dual-row',
        role: ['admin', 'organizer'],
        login_app_id: null,
        status: 'active',
        organization_id: ORG_A,
        auth_user_id: AUTH_USER_ID,
      },
    ];
    tripOrganizationId = ORG_A;

    await expect(assertTripOwnership(TRIP_ID)).rejects.toBeInstanceOf(TripNotFoundOrForbidden);
  });
});

describe('assertOrgMembership', () => {
  it('returns the caller when they are an organisator in the target org', async () => {
    const { assertOrgMembership } = await import('@/lib/services/trip/trip-auth-guard');
    userRows = [
      {
        id: 'user-row-a',
        role: ['organizer'],
        login_app_id: null,
        status: 'active',
        organization_id: ORG_A,
        auth_user_id: AUTH_USER_ID,
      },
    ];

    const result = await assertOrgMembership(ORG_A);

    expect(result.organizationId).toBe(ORG_A);
    expect(result.dbUserId).toBe('user-row-a');
    expect(result.actorId).toBe('user-row-a');
  });

  it('throws 403 for an admin, even in their own org', async () => {
    const { assertOrgMembership } = await import('@/lib/services/trip/trip-auth-guard');
    userRows = [
      {
        id: 'admin-row',
        role: ['admin'],
        login_app_id: null,
        status: 'active',
        organization_id: ORG_A,
        auth_user_id: AUTH_USER_ID,
      },
    ];

    await expect(assertOrgMembership(ORG_A)).rejects.toMatchObject({ status: 403 });
    await expect(assertOrgMembership(ORG_B)).rejects.toMatchObject({ status: 403 });
  });

  it('throws 403 for an organizer whose account holds admin on another org row', async () => {
    const { assertOrgMembership } = await import('@/lib/services/trip/trip-auth-guard');
    userRows = [
      {
        id: 'org-row',
        role: ['organizer'],
        login_app_id: null,
        status: 'active',
        organization_id: ORG_A,
        auth_user_id: AUTH_USER_ID,
      },
      {
        id: 'admin-row',
        role: ['admin'],
        login_app_id: null,
        status: 'active',
        organization_id: ORG_B,
        auth_user_id: AUTH_USER_ID,
      },
    ];

    await expect(assertOrgMembership(ORG_A)).rejects.toMatchObject({ status: 403 });
  });

  it('throws 403 when the caller is an organisator in a different org', async () => {
    const { assertOrgMembership, OrgAccessError } =
      await import('@/lib/services/trip/trip-auth-guard');
    userRows = [
      {
        id: 'user-row-a',
        role: ['organizer'],
        login_app_id: null,
        status: 'active',
        organization_id: ORG_A,
        auth_user_id: AUTH_USER_ID,
      },
    ];

    await expect(assertOrgMembership(ORG_B)).rejects.toBeInstanceOf(OrgAccessError);
    await expect(assertOrgMembership(ORG_B)).rejects.toMatchObject({ status: 403 });
  });

  it('throws 401 when there is no session', async () => {
    const { assertOrgMembership, OrgAccessError } =
      await import('@/lib/services/trip/trip-auth-guard');
    authUser = null;

    await expect(assertOrgMembership(ORG_A)).rejects.toBeInstanceOf(OrgAccessError);
    await expect(assertOrgMembership(ORG_A)).rejects.toMatchObject({ status: 401 });
  });

  it('throws 403 when the caller is only a pilgrim in the target org', async () => {
    const { assertOrgMembership } = await import('@/lib/services/trip/trip-auth-guard');
    userRows = [
      {
        id: 'pilgrim-row',
        role: ['pilgrim'],
        login_app_id: null,
        status: 'active',
        organization_id: ORG_A,
        auth_user_id: AUTH_USER_ID,
      },
    ];

    await expect(assertOrgMembership(ORG_A)).rejects.toMatchObject({ status: 403 });
  });
});

describe('assertOrganizerSession', () => {
  it('returns an organizer row when the caller is staff in some org', async () => {
    const { assertOrganizerSession } = await import('@/lib/services/trip/trip-auth-guard');
    userRows = [
      {
        id: 'pilgrim-row',
        role: ['pilgrim'],
        login_app_id: null,
        status: 'active',
        organization_id: ORG_A,
        auth_user_id: AUTH_USER_ID,
      },
      {
        id: 'org-row',
        role: ['organizer'],
        login_app_id: null,
        status: 'active',
        organization_id: ORG_B,
        auth_user_id: AUTH_USER_ID,
      },
    ];

    const result = await assertOrganizerSession();

    expect(result.dbUserId).toBe('org-row');
    expect(result.actorId).toBe('org-row');
  });

  it('throws 403 for an admin + organizer session', async () => {
    const { assertOrganizerSession } = await import('@/lib/services/trip/trip-auth-guard');
    userRows = [
      {
        id: 'dual-row',
        role: ['admin', 'organizer'],
        login_app_id: null,
        status: 'active',
        organization_id: ORG_A,
        auth_user_id: AUTH_USER_ID,
      },
    ];

    await expect(assertOrganizerSession()).rejects.toMatchObject({ status: 403 });
  });

  it('throws 403 for an admin-only session', async () => {
    const { assertOrganizerSession } = await import('@/lib/services/trip/trip-auth-guard');
    userRows = [
      {
        id: 'admin-row',
        role: ['admin'],
        login_app_id: null,
        status: 'active',
        organization_id: ORG_A,
        auth_user_id: AUTH_USER_ID,
      },
    ];

    await expect(assertOrganizerSession()).rejects.toMatchObject({ status: 403 });
  });

  it('throws 403 for a pilgrim-only session', async () => {
    const { assertOrganizerSession } = await import('@/lib/services/trip/trip-auth-guard');
    userRows = [
      {
        id: 'pilgrim-row',
        role: ['pilgrim'],
        login_app_id: null,
        status: 'active',
        organization_id: ORG_A,
        auth_user_id: AUTH_USER_ID,
      },
    ];

    await expect(assertOrganizerSession()).rejects.toMatchObject({ status: 403 });
  });

  it('throws 401 when there is no session', async () => {
    const { assertOrganizerSession } = await import('@/lib/services/trip/trip-auth-guard');
    authUser = null;

    await expect(assertOrganizerSession()).rejects.toMatchObject({ status: 401 });
  });
});

describe('assertAccommodationOwnership', () => {
  const ACCOMMODATION_ID = '00000000-0000-0000-0000-0000000000dd';

  it('returns the caller when they own the accommodation via its trip org', async () => {
    const { assertAccommodationOwnership } = await import('@/lib/services/trip/trip-auth-guard');
    userRows = [
      {
        id: 'user-row-a',
        role: ['organizer'],
        login_app_id: null,
        status: 'active',
        organization_id: ORG_A,
        auth_user_id: AUTH_USER_ID,
      },
    ];
    accommodationTripId = TRIP_ID;
    tripOrganizationId = ORG_A;

    const result = await assertAccommodationOwnership(ACCOMMODATION_ID);

    expect(result.organizationId).toBe(ORG_A);
  });

  it('throws 403 for an accommodation in another org', async () => {
    const { assertAccommodationOwnership } = await import('@/lib/services/trip/trip-auth-guard');
    userRows = [
      {
        id: 'user-row-a',
        role: ['organizer'],
        login_app_id: null,
        status: 'active',
        organization_id: ORG_A,
        auth_user_id: AUTH_USER_ID,
      },
    ];
    accommodationTripId = TRIP_ID;
    tripOrganizationId = ORG_B;

    await expect(assertAccommodationOwnership(ACCOMMODATION_ID)).rejects.toMatchObject({
      status: 403,
    });
  });

  it('throws 403 when the accommodation does not exist', async () => {
    const { assertAccommodationOwnership } = await import('@/lib/services/trip/trip-auth-guard');
    userRows = [
      {
        id: 'user-row-a',
        role: ['organizer'],
        login_app_id: null,
        status: 'active',
        organization_id: ORG_A,
        auth_user_id: AUTH_USER_ID,
      },
    ];
    accommodationTripId = null;

    await expect(assertAccommodationOwnership(ACCOMMODATION_ID)).rejects.toMatchObject({
      status: 403,
    });
  });

  it('returns the caller when the accommodation belongs to the expected trip', async () => {
    const { assertAccommodationOwnership } = await import('@/lib/services/trip/trip-auth-guard');
    userRows = [
      {
        id: 'user-row-a',
        role: ['organizer'],
        login_app_id: null,
        status: 'active',
        organization_id: ORG_A,
        auth_user_id: AUTH_USER_ID,
      },
    ];
    accommodationTripId = TRIP_ID;
    tripOrganizationId = ORG_A;

    const result = await assertAccommodationOwnership(ACCOMMODATION_ID, TRIP_ID);

    expect(result.actorId).toBe('user-row-a');
  });

  it('throws 403 when the accommodation belongs to another trip than expected', async () => {
    const { assertAccommodationOwnership } = await import('@/lib/services/trip/trip-auth-guard');
    userRows = [
      {
        id: 'user-row-a',
        role: ['organizer'],
        login_app_id: null,
        status: 'active',
        organization_id: ORG_A,
        auth_user_id: AUTH_USER_ID,
      },
    ];
    accommodationTripId = TRIP_ID;
    tripOrganizationId = ORG_A;

    await expect(
      assertAccommodationOwnership(ACCOMMODATION_ID, '00000000-0000-0000-0000-00000000cccc'),
    ).rejects.toMatchObject({ status: 403 });
  });
});

describe('guardOrganizer (bearer token)', () => {
  const BEARER = 'Bearer test-token';

  it('returns the organizer for an organizer token', async () => {
    const { guardOrganizer } = await import('@/lib/services/trip/trip-auth-guard');
    userRows = [
      {
        id: 'org-row',
        role: ['organizer'],
        login_app_id: null,
        status: 'active',
        organization_id: ORG_A,
        auth_user_id: AUTH_USER_ID,
      },
    ];

    const result = await guardOrganizer(BEARER);

    expect(result.status).toBe(200);
    expect(result.user?.dbUserId).toBe('org-row');
    expect(result.user?.actorId).toBe('org-row');
  });

  it.each([[['admin']], [['admin', 'organizer']]])('answers 403 for %j', async (role) => {
    const { guardOrganizer } = await import('@/lib/services/trip/trip-auth-guard');
    userRows = [
      {
        id: 'row',
        role,
        login_app_id: null,
        status: 'active',
        organization_id: ORG_A,
        auth_user_id: AUTH_USER_ID,
      },
    ];

    const result = await guardOrganizer(BEARER);

    expect(result.status).toBe(403);
    expect(result.user).toBeNull();
  });

  it('answers 401 without a bearer token', async () => {
    const { guardOrganizer } = await import('@/lib/services/trip/trip-auth-guard');

    const result = await guardOrganizer(null);

    expect(result.status).toBe(401);
  });

  it('answers 401 when the account has no users row', async () => {
    const { guardOrganizer } = await import('@/lib/services/trip/trip-auth-guard');

    const result = await guardOrganizer(BEARER, ORG_A);

    expect(result.status).toBe(401);
    expect(result.user).toBeNull();
  });
});

// UC-PLAT-004: one auth user, one `users` row per organisation.
describe('guardOrganizer for an organizer in two organisations', () => {
  const BEARER = 'Bearer test-token';

  beforeEach(() => {
    userRows = [
      {
        id: 'row-a',
        role: ['organizer'],
        login_app_id: null,
        status: 'active',
        organization_id: ORG_A,
        auth_user_id: AUTH_USER_ID,
      },
      {
        id: 'row-b',
        role: ['organizer'],
        login_app_id: null,
        status: 'active',
        organization_id: ORG_B,
        auth_user_id: AUTH_USER_ID,
      },
    ];
  });

  it('resolves the row of the chosen organisation', async () => {
    const { guardOrganizer } = await import('@/lib/services/trip/trip-auth-guard');

    const result = await guardOrganizer(BEARER, ORG_B);

    expect(result.status).toBe(200);
    expect(result.user?.dbUserId).toBe('row-b');
    expect(result.user?.organizationId).toBe(ORG_B);
  });

  it('never resolves a foreign organisation, so the org check refuses it', async () => {
    const { guardOrganizer, isOrganizerFromDifferentOrg } =
      await import('@/lib/services/trip/trip-auth-guard');
    const FOREIGN_ORG = '00000000-0000-0000-0000-0000000000cc';

    const result = await guardOrganizer(BEARER, FOREIGN_ORG);

    expect(result.user?.organizationId).not.toBe(FOREIGN_ORG);
    expect(
      isOrganizerFromDifferentOrg(result.user!.role, result.user!.organizationId, FOREIGN_ORG),
    ).toBe(true);
  });

  it('skips a non-organizer row in the chosen organisation', async () => {
    const { guardOrganizer } = await import('@/lib/services/trip/trip-auth-guard');
    userRows[1] = { ...userRows[1], role: ['pilgrim'], login_app_id: null, status: 'active' };

    const result = await guardOrganizer(BEARER, ORG_B);

    expect(result.user?.organizationId).toBe(ORG_A);
  });
});

// Card #281: an admin acts as organizer of exactly the org its grant covers.
describe('admin acting as organizer through an org grant', () => {
  const ADMIN_ROW: UserRow = {
    id: 'admin-row',
    role: ['admin'],
    login_app_id: null,
    status: 'active',
    organization_id: null as unknown as string,
    auth_user_id: AUTH_USER_ID,
  };

  function grantFor(organizationId: string) {
    userRows = [ADMIN_ROW];
    actingOrgRpcResult = { data: organizationId, error: null };
  }

  it('assertOrgMembership returns the synthetic organizer for the granted org', async () => {
    const { assertOrgMembership } = await import('@/lib/services/trip/trip-auth-guard');
    grantFor(ORG_A);

    await expect(assertOrgMembership(ORG_A)).resolves.toEqual({
      authUserId: AUTH_USER_ID,
      dbUserId: 'admin-row',
      role: ['organizer'],
      organizationId: ORG_A,
      actorId: null,
      actingAsAdmin: true,
    });
    expect(actingOrgRpc).toHaveBeenCalledWith('current_acting_org_id');
  });

  it('assertOrgMembership answers 403 for another org', async () => {
    const { assertOrgMembership } = await import('@/lib/services/trip/trip-auth-guard');
    grantFor(ORG_A);

    await expect(assertOrgMembership(ORG_B)).rejects.toMatchObject({ status: 403 });
  });

  it('assertOrgMembership answers 403 when the grant RPC errors', async () => {
    const { assertOrgMembership } = await import('@/lib/services/trip/trip-auth-guard');
    userRows = [ADMIN_ROW];
    actingOrgRpcResult = { data: ORG_A, error: { code: '500' } };

    await expect(assertOrgMembership(ORG_A)).rejects.toMatchObject({ status: 403 });
  });

  it('assertTripOwnership accepts a trip of the granted org', async () => {
    const { assertTripOwnership } = await import('@/lib/services/trip/trip-auth-guard');
    grantFor(ORG_A);
    tripOrganizationId = ORG_A;

    const result = await assertTripOwnership(TRIP_ID);

    expect(result).toMatchObject({ dbUserId: 'admin-row', organizationId: ORG_A, actorId: null });
  });

  it('assertTripOwnership rejects a trip of another org', async () => {
    const { assertTripOwnership, TripNotFoundOrForbidden } =
      await import('@/lib/services/trip/trip-auth-guard');
    grantFor(ORG_A);
    tripOrganizationId = ORG_B;

    await expect(assertTripOwnership(TRIP_ID)).rejects.toBeInstanceOf(TripNotFoundOrForbidden);
  });

  it('assertAccommodationOwnership rejects an accommodation of another org', async () => {
    const { assertAccommodationOwnership } = await import('@/lib/services/trip/trip-auth-guard');
    grantFor(ORG_A);
    accommodationTripId = TRIP_ID;
    tripOrganizationId = ORG_B;

    await expect(assertAccommodationOwnership('acc-1')).rejects.toMatchObject({ status: 403 });
  });

  it('assertOrganizerSession returns the synthetic organizer', async () => {
    const { assertOrganizerSession } = await import('@/lib/services/trip/trip-auth-guard');
    grantFor(ORG_A);

    const result = await assertOrganizerSession();

    expect(result).toMatchObject({ dbUserId: 'admin-row', role: ['organizer'], actorId: null });
    expect(result.organizationId).toBe(ORG_A);
  });

  it('assertOrganizerSession answers 403 without a grant', async () => {
    const { assertOrganizerSession } = await import('@/lib/services/trip/trip-auth-guard');
    userRows = [ADMIN_ROW];

    await expect(assertOrganizerSession()).rejects.toMatchObject({ status: 403 });
  });

  it('guardOrganizer returns 200 with the synthetic organizer', async () => {
    const { guardOrganizer } = await import('@/lib/services/trip/trip-auth-guard');
    grantFor(ORG_A);

    const result = await guardOrganizer('Bearer test-token');

    expect(result.status).toBe(200);
    expect(result.user).toMatchObject({
      dbUserId: 'admin-row',
      role: ['organizer'],
      organizationId: ORG_A,
      actorId: null,
    });
  });

  it('guardOrganizer sends the caller token so the grant RPC runs as the caller', async () => {
    const { createClient } = await import('@supabase/supabase-js');
    const { guardOrganizer } = await import('@/lib/services/trip/trip-auth-guard');
    grantFor(ORG_A);

    await guardOrganizer('Bearer test-token');

    expect(vi.mocked(createClient).mock.calls.at(-1)?.[2]).toEqual({
      global: { headers: { Authorization: 'Bearer test-token' } },
    });
  });
});
