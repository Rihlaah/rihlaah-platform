import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

interface UserRow {
  id: string;
  role: string[];
  organization_id: string;
  auth_user_id: string;
}

let authUser: { id: string } | null = null;
let userRows: UserRow[] = [];
let tripOrganizationId: string | null = null;

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: vi.fn(async () => ({
    auth: {
      getUser: vi.fn(async () => ({ data: { user: authUser }, error: null })),
    },
  })),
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

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: vi.fn(() => ({
    from: (table: string) => {
      if (table === 'users') {
        return makeUsersChain();
      }
      if (table === 'trips') {
        return makeTripsChain();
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
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('assertTripOwnership', () => {
  it('returns user for a multi-org organisator when the trip belongs to one of their orgs', async () => {
    const { assertTripOwnership } = await import('@/lib/services/trip/trip-auth-guard');
    userRows = [
      { id: 'user-row-a', role: ['organizer'], organization_id: ORG_A, auth_user_id: AUTH_USER_ID },
      { id: 'user-row-b', role: ['organizer'], organization_id: ORG_B, auth_user_id: AUTH_USER_ID },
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
      { id: 'user-row-a', role: ['organizer'], organization_id: ORG_A, auth_user_id: AUTH_USER_ID },
      { id: 'user-row-b', role: ['organizer'], organization_id: ORG_B, auth_user_id: AUTH_USER_ID },
    ];
    const UNRELATED_ORG = '00000000-0000-0000-0000-0000000000cc';
    tripOrganizationId = UNRELATED_ORG;

    await expect(assertTripOwnership(TRIP_ID)).rejects.toBeInstanceOf(TripNotFoundOrForbidden);
  });

  it('returns user for a single-org organisator on a trip in their org', async () => {
    const { assertTripOwnership } = await import('@/lib/services/trip/trip-auth-guard');
    userRows = [
      { id: 'user-row-a', role: ['organizer'], organization_id: ORG_A, auth_user_id: AUTH_USER_ID },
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

  it('returns admin without checking the trip organisation', async () => {
    const { assertTripOwnership } = await import('@/lib/services/trip/trip-auth-guard');
    userRows = [
      { id: 'admin-row', role: ['admin'], organization_id: ORG_A, auth_user_id: AUTH_USER_ID },
    ];
    const UNRELATED_ORG = '00000000-0000-0000-0000-0000000000cc';
    tripOrganizationId = UNRELATED_ORG;

    const result = await assertTripOwnership(TRIP_ID);

    expect(result.role).toContain('admin');
  });
});
