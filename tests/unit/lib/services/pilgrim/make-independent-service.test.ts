import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { OrgAccessError } from '@/lib/services/trip/trip-auth-guard';

import type * as TripAuthGuard from '@/lib/services/trip/trip-auth-guard';

// ── Fixtures ─────────────────────────────────────────────────────────────────

const PILGRIM_ID = '11111111-1111-4111-8111-111111111111';
const ORGANIZATION_ID = 'org-1';
const MAIN_BOOKER_PILGRIM_ID = 'main-pilgrim-1';
const SHARED_AUTH_USER_ID = 'shared-auth-1';
const NEW_AUTH_USER_ID = 'new-auth-1';
const ACTOR_AUTH_USER_ID = 'actor-auth-1';
const EXISTING_AUTH_USER_ID = 'existing-auth-1';
const FORBIDDEN_STATUS = 403;

interface AdminScenario {
  ownAuthUserId: string | null;
  ownBookingRows: { booking_id: string; type: string }[];
  mainBookerAuthUserId: string | null;
  emailTakenInOrganization: boolean;
}

let scenario: AdminScenario;

function dependentScenario(): AdminScenario {
  return {
    ownAuthUserId: SHARED_AUTH_USER_ID,
    ownBookingRows: [{ booking_id: 'booking-1', type: 'additional' }],
    mainBookerAuthUserId: SHARED_AUTH_USER_ID,
    emailTakenInOrganization: false,
  };
}

// ── Admin client stub (chainable query builder for the pre-checks) ─────────────

interface QueryState {
  table: string;
  columns: string;
  filters: Record<string, unknown>;
}

function resolvePilgrimsQuery(state: QueryState) {
  if (state.columns === 'id') {
    return {
      data: scenario.emailTakenInOrganization ? [{ id: 'other-pilgrim' }] : [],
      error: null,
    };
  }
  if (Array.isArray(state.filters.id)) {
    return { data: [{ auth_user_id: scenario.mainBookerAuthUserId }], error: null };
  }
  return { data: { auth_user_id: scenario.ownAuthUserId }, error: null };
}

function resolveBookingPilgrimsQuery(state: QueryState) {
  if (state.columns === 'pilgrim_id') {
    return { data: [{ pilgrim_id: MAIN_BOOKER_PILGRIM_ID }], error: null };
  }
  return { data: scenario.ownBookingRows, error: null };
}

function resolveAdminQuery(state: QueryState) {
  if (state.table === 'pilgrims') {
    return resolvePilgrimsQuery(state);
  }
  if (state.table === 'booking_pilgrims') {
    return resolveBookingPilgrimsQuery(state);
  }
  throw new Error(`Unexpected admin query on ${state.table}`);
}

function createQueryBuilder(table: string) {
  const state: QueryState = { table, columns: '', filters: {} };
  const resolve = () => Promise.resolve(resolveAdminQuery(state));
  const builder = {
    select: (columns: string) => ((state.columns = columns), builder),
    eq: (column: string, value: unknown) => ((state.filters[column] = value), builder),
    in: (column: string, value: unknown) => ((state.filters[column] = value), builder),
    neq: () => builder,
    ilike: (column: string, value: unknown) => ((state.filters[column] = value), builder),
    limit: () => builder,
    maybeSingle: resolve,
    then: (onFulfilled: (value: unknown) => unknown, onRejected?: (reason: unknown) => unknown) =>
      resolve().then(onFulfilled, onRejected),
  };
  return builder;
}

const deleteUserMock = vi.fn();
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => createQueryBuilder(table),
    auth: { admin: { deleteUser: (authUserId: string) => deleteUserMock(authUserId) } },
  }),
}));

const rpcMock = vi.fn();
vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({
    rpc: (name: string, params: unknown) => rpcMock(name, params),
  }),
}));

// ── Module boundaries ────────────────────────────────────────────────────────

const fetchPilgrimMock = vi.fn();
vi.mock('@/lib/services/pilgrim/passport-update-link-service', () => ({
  fetchPilgrim: (pilgrimId: string) => fetchPilgrimMock(pilgrimId),
}));

const provisionAccountMock = vi.fn();
vi.mock('@/lib/auth/provision-account', () => ({
  provisionAccount: (...args: unknown[]) => provisionAccountMock(...args),
}));

const ensurePublicUserMock = vi.fn();
vi.mock('@/lib/services/pilgrim/pilgrim-account-service', () => ({
  ensurePublicUser: (...args: unknown[]) => ensurePublicUserMock(...args),
}));

const startAccessMock = vi.fn();
vi.mock('@/lib/services/app-access/start-app-access', () => ({
  getsStartMail: ({ reason }: { reason: string | null }) => reason === 'mail_pending',
  startAppAccessOfPilgrim: (...args: unknown[]) => startAccessMock(...args),
}));

function startedWith(reason: string | null, accessFrom: string | null = null) {
  return {
    statuses: reason === 'no_trip' ? [] : [{ reason, accessFrom }],
    withoutAccountPages: new Set<string>(),
  };
}

const sendAlertMock = vi.fn();
vi.mock('@/lib/monitoring/alert', () => ({
  sendAlert: (options: unknown) => sendAlertMock(options),
}));

// Mocks only `assertOrgMembership`; the real `OrgAccessError` class is kept so
// the `instanceof` checks below stay valid.
const assertOrgMembershipMock = vi.fn();
vi.mock('@/lib/services/trip/trip-auth-guard', async (importOriginal) => {
  const actual = await importOriginal<typeof TripAuthGuard>();
  return {
    ...actual,
    assertOrgMembership: (organizationId: string) => assertOrgMembershipMock(organizationId),
  };
});

async function importService() {
  return import('@/lib/services/pilgrim/make-independent-service');
}

const VALID_INPUT = { email: 'Nieuw@Example.test', mobile: '0612345678', countryCode: 'BE' };

beforeEach(() => {
  scenario = dependentScenario();
  fetchPilgrimMock.mockResolvedValue({
    id: PILGRIM_ID,
    first_name: 'Yusuf',
    last_name: 'Bakker',
    email: null,
    organization_id: ORGANIZATION_ID,
    passport_expiry_date: null,
  });
  assertOrgMembershipMock.mockResolvedValue({
    organizationId: ORGANIZATION_ID,
    authUserId: ACTOR_AUTH_USER_ID,
  });
  provisionAccountMock.mockResolvedValue({
    authUserId: NEW_AUTH_USER_ID,
    appId: 'rihlaah',
    created: true,
    neverSignedIn: true,
  });
  ensurePublicUserMock.mockResolvedValue(undefined);
  startAccessMock.mockResolvedValue(startedWith('mail_pending'));
  rpcMock.mockResolvedValue({ data: { pilgrim_id: PILGRIM_ID }, error: null });
  deleteUserMock.mockResolvedValue({ data: {}, error: null });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ── Tests ────────────────────────────────────────────────────────────────────

describe('makePilgrimIndependent', () => {
  it('creates a new account, relinks the pilgrim and starts the app access', async () => {
    const { makePilgrimIndependent } = await importService();

    const result = await makePilgrimIndependent(PILGRIM_ID, VALID_INPUT);

    expect(result.success).toBe(true);
    expect(result.message).toContain('nieuw@example.test');
    expect(provisionAccountMock).toHaveBeenCalledWith({
      email: 'nieuw@example.test',
      organizationId: ORGANIZATION_ID,
      role: 'pilgrim',
      actorAuthUserId: ACTOR_AUTH_USER_ID,
    });
    expect(ensurePublicUserMock).toHaveBeenCalledWith({
      login: { authUserId: NEW_AUTH_USER_ID, appId: 'rihlaah' },
      email: 'nieuw@example.test',
      organizationId: ORGANIZATION_ID,
      firstName: 'Yusuf',
      lastName: 'Bakker',
    });
    expect(rpcMock).toHaveBeenCalledWith('rpc_make_pilgrim_independent', {
      p_pilgrim_id: PILGRIM_ID,
      p_auth_user_id: NEW_AUTH_USER_ID,
      p_email: 'nieuw@example.test',
      p_mobile: '0612345678',
      p_country_code: 'BE',
    });
    expect(startAccessMock).toHaveBeenCalledWith(ORGANIZATION_ID, PILGRIM_ID);
    expect(rpcMock.mock.invocationCallOrder[0]).toBeLessThan(
      startAccessMock.mock.invocationCallOrder[0],
    );
  });

  it.each([
    ['too_early', '2027-05-01', 'verstuurd vanaf 1 mei 2027'],
    ['deposit_open', null, 'zodra de aanbetaling is voldaan'],
    ['off', null, 'zodra de pelgrim toegang heeft tot een reis'],
    ['no_trip', null, 'zodra de pelgrim toegang heeft tot een reis'],
  ])('says when the invitation follows: %s', async (reason, accessFrom, expected) => {
    startAccessMock.mockResolvedValue(startedWith(reason, accessFrom));
    const { makePilgrimIndependent } = await importService();

    const result = await makePilgrimIndependent(PILGRIM_ID, VALID_INPUT);

    expect(result.success).toBe(true);
    expect(result.message).toContain(expected);
  });

  it('says that no mail goes out for an app without account pages', async () => {
    startAccessMock.mockResolvedValue({
      ...startedWith('mail_pending'),
      withoutAccountPages: new Set([PILGRIM_ID]),
    });
    const { makePilgrimIndependent } = await importService();

    const result = await makePilgrimIndependent(PILGRIM_ID, VALID_INPUT);

    expect(result.message).toContain("geen accountpagina's ingesteld");
  });

  it('still reports success when the access cannot be started after the relink', async () => {
    startAccessMock.mockRejectedValue(new Error('down'));
    const { makePilgrimIndependent } = await importService();

    const result = await makePilgrimIndependent(PILGRIM_ID, VALID_INPUT);

    expect(rpcMock).toHaveBeenCalledTimes(1);
    expect(result.success).toBe(true);
    expect(result.message).toContain('onafhankelijk gemaakt');
    expect(result.message).toContain('vannacht opnieuw geprobeerd');
    expect(deleteUserMock).not.toHaveBeenCalled();
    expect(sendAlertMock).toHaveBeenCalledWith(
      expect.objectContaining({ eventKey: 'actions.make-pilgrim-independent.activation-failed' }),
    );
  });

  it('reuses an existing auth user instead of creating one', async () => {
    provisionAccountMock.mockResolvedValue({
      authUserId: EXISTING_AUTH_USER_ID,
      appId: 'rihlaah',
      created: false,
      neverSignedIn: false,
    });
    const { makePilgrimIndependent } = await importService();

    const result = await makePilgrimIndependent(PILGRIM_ID, VALID_INPUT);

    expect(result.success).toBe(true);
    expect(rpcMock).toHaveBeenCalledWith(
      'rpc_make_pilgrim_independent',
      expect.objectContaining({ p_auth_user_id: EXISTING_AUTH_USER_ID }),
    );
  });

  it('refuses a main booker without touching accounts', async () => {
    scenario.ownBookingRows = [{ booking_id: 'booking-1', type: 'main' }];
    const { makePilgrimIndependent } = await importService();

    const result = await makePilgrimIndependent(PILGRIM_ID, VALID_INPUT);

    expect(result).toEqual({
      success: false,
      message: 'Deze pelgrim is geen afhankelijke pelgrim.',
    });
    expect(provisionAccountMock).not.toHaveBeenCalled();
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('refuses an email already used by another pilgrim in the organization', async () => {
    scenario.emailTakenInOrganization = true;
    const { makePilgrimIndependent } = await importService();

    const result = await makePilgrimIndependent(PILGRIM_ID, VALID_INPUT);

    expect(result).toEqual({
      success: false,
      message: 'Dit e-mailadres is al in gebruik binnen de organisatie.',
    });
    expect(provisionAccountMock).not.toHaveBeenCalled();
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('deletes a newly created auth user when the RPC fails', async () => {
    rpcMock.mockResolvedValue({ data: null, error: { message: 'EMAIL_IN_USE' } });
    const { makePilgrimIndependent } = await importService();

    const result = await makePilgrimIndependent(PILGRIM_ID, VALID_INPUT);

    expect(deleteUserMock).toHaveBeenCalledWith(NEW_AUTH_USER_ID);
    expect(result).toEqual({
      success: false,
      message: 'Dit e-mailadres is al in gebruik binnen de organisatie.',
    });
    expect(startAccessMock).not.toHaveBeenCalled();
  });

  it('keeps a reused auth user when the RPC fails', async () => {
    provisionAccountMock.mockResolvedValue({
      authUserId: EXISTING_AUTH_USER_ID,
      appId: 'rihlaah',
      created: false,
      neverSignedIn: false,
    });
    rpcMock.mockResolvedValue({ data: null, error: { message: 'EMAIL_IN_USE' } });
    const { makePilgrimIndependent } = await importService();

    const result = await makePilgrimIndependent(PILGRIM_ID, VALID_INPUT);

    expect(deleteUserMock).not.toHaveBeenCalled();
    expect(result.success).toBe(false);
  });

  it('propagates OrgAccessError and does nothing else', async () => {
    assertOrgMembershipMock.mockRejectedValue(new OrgAccessError('Forbidden', FORBIDDEN_STATUS));
    const { makePilgrimIndependent } = await importService();

    await expect(makePilgrimIndependent(PILGRIM_ID, VALID_INPUT)).rejects.toBeInstanceOf(
      OrgAccessError,
    );
    expect(provisionAccountMock).not.toHaveBeenCalled();
    expect(rpcMock).not.toHaveBeenCalled();
    expect(sendAlertMock).not.toHaveBeenCalled();
  });

  it('returns the validation message for an invalid email without fetching', async () => {
    const { makePilgrimIndependent } = await importService();

    const result = await makePilgrimIndependent(PILGRIM_ID, {
      ...VALID_INPUT,
      email: 'geen-email',
    });

    expect(result).toEqual({ success: false, message: 'Ongeldig e-mailadres' });
    expect(fetchPilgrimMock).not.toHaveBeenCalled();
  });
});
