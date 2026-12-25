import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createTwoLoginDb, type TwoLoginDb } from '../../stubs/two-login-db';

// Card #817: a `users` row of a company's own app never opens the platform, even
// if it held a platform role (the backend refuses to store such a row). The
// proxy, the login page and /dashboard have the same proof in their own tests.

const ORG = 'org-own-app';
const APP = 'demotravel';
const LOGIN = 'login-1';

const state = vi.hoisted(() => ({ db: null as unknown }));
const db = () => state.db as TwoLoginDb;
const session = {
  auth: { getUser: async () => ({ data: { user: { id: LOGIN } }, error: null }) },
  rpc: async () => ({ data: ORG, error: null }),
};

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => db().client }));
vi.mock('@/lib/supabase/client', () => ({
  supabase: { from: (table: string) => db().client.from(table) },
}));
vi.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: async () => session }));
vi.mock('@/lib/supabase/bearer', () => ({ createBearerUserClient: () => session }));

const { isAccountAllowedOnPlatform } = await import('@/lib/auth/platform-access-server');
const { resolveActingContext } = await import('@/lib/auth/acting-context');
const { resolveOrganizerCaller } = await import('@/lib/auth/organizer-caller');
const { authenticateOrganizer } = await import('@/lib/services/organizer/organizer-auth');
const { getAuthenticatedOrganizer } = await import('@/lib/services/discount/organizer-auth');
const { assertOrganizerSession, assertOrgMembership, guardOrganizer } =
  await import('@/lib/services/trip/trip-auth-guard');
const { userService } = await import('@/lib/repositories/user-repository');

const accepts = (promise: Promise<unknown>) =>
  promise.then(
    () => true,
    () => false,
  );

const gates: Record<string, () => Promise<boolean>> = {
  isAccountAllowedOnPlatform: () => isAccountAllowedOnPlatform(LOGIN),
  resolveOrganizerCaller: async () => (await resolveOrganizerCaller(null, LOGIN)) !== null,
  authenticateOrganizer: () => accepts(authenticateOrganizer('Bearer token', ORG)),
  getAuthenticatedOrganizer: async () => (await getAuthenticatedOrganizer(ORG)) !== null,
  guardOrganizer: async () => (await guardOrganizer('Bearer token', ORG)).user !== null,
  assertOrgMembership: () => accepts(assertOrgMembership(ORG)),
  assertOrganizerSession: () => accepts(assertOrganizerSession()),
  'organization chooser': async () => (await userService.getUserOrganizations(LOGIN)).length > 0,
};
const GATES = Object.keys(gates);

function seedRow(role: string[], loginAppId: string | null) {
  db().tables.organizations = [{ id: ORG, company_name: 'Own App Travel' }];
  db().tables.users = [
    {
      id: 'row-1',
      organization_id: ORG,
      auth_user_id: LOGIN,
      email: 'fatima@example.test',
      status: 'active',
      role,
      login_app_id: loginAppId,
    },
  ];
}

beforeEach(() => {
  state.db = createTwoLoginDb({ [ORG]: APP });
});

describe.each(GATES)('%s', (gate) => {
  it('lets the organizer in on the Rihlaah login', async () => {
    seedRow(['organizer'], null);

    expect(await gates[gate]()).toBe(true);
  });

  it.each([['pilgrim'], ['guide'], ['organizer'], ['marketer'], ['admin']])(
    'refuses an app login with role %s',
    async (role) => {
      seedRow([role], APP);

      expect(await gates[gate]()).toBe(false);
    },
  );
});

it('an app login never becomes an admin with an organization grant', async () => {
  seedRow(['admin'], APP);

  expect(await resolveActingContext(session as never, LOGIN)).toEqual({
    kind: 'organizer',
    roles: [],
  });
});
