import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createTwoLoginDb, type TwoLoginDb } from '../../stubs/two-login-db';

import type * as ActingContextModule from '@/lib/auth/acting-context';

// Card #817/#818: the row of the requested company must be active and hold the
// organizer role; any other row is refused, a marketer's included.

const ORG = 'org-a';
const OTHER = 'org-b';
const LOGIN = 'login-1';

const state = vi.hoisted(() => ({ db: null as unknown }));
const db = () => state.db as TwoLoginDb;
const session = {
  auth: { getUser: async () => ({ data: { user: { id: LOGIN } }, error: null }) },
  rpc: async () => ({ data: null, error: null }),
};

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => db().client }));
vi.mock('@/lib/supabase/bearer', () => ({ createBearerUserClient: () => session }));

const contextOverride = vi.hoisted(() => ({ value: null as unknown }));
vi.mock('@/lib/auth/acting-context', async (importOriginal) => {
  const actual = await importOriginal<typeof ActingContextModule>();
  return {
    resolveActingContext: (...args: Parameters<typeof actual.resolveActingContext>) =>
      contextOverride.value ?? actual.resolveActingContext(...args),
  };
});

const { authenticateOrganizer } = await import('@/lib/services/organizer/organizer-auth');
const { OrganizerForbiddenError } =
  await import('@/lib/services/organizer/organizer-service-errors');

function row(organizationId: string, role: string[], status = 'active') {
  return {
    id: `row-${organizationId}`,
    organization_id: organizationId,
    auth_user_id: LOGIN,
    role,
    status,
    login_app_id: null,
  };
}

const call = (organizationId?: string) => authenticateOrganizer('Bearer token', organizationId);

beforeEach(() => {
  contextOverride.value = null;
  state.db = createTwoLoginDb({ [ORG]: null, [OTHER]: null });
});

describe('authenticateOrganizer role and status', () => {
  it.each([
    [['app_organizer']],
    [['guide']],
    [['pilgrim']],
    [['app_organizer', 'guide']],
    [['marketer']],
    [[]],
  ])('refuses a row with roles %j', async (roles) => {
    db().tables.users = [row(ORG, roles)];

    await expect(call(ORG)).rejects.toBeInstanceOf(OrganizerForbiddenError);
    await expect(call()).rejects.toBeInstanceOf(OrganizerForbiddenError);
  });

  it.each(['inactive', 'pending'])('refuses an organizer whose row is %s', async (status) => {
    db().tables.users = [row(ORG, ['organizer'], status)];

    await expect(call(ORG)).rejects.toBeInstanceOf(OrganizerForbiddenError);
  });

  it.each([[['organizer']], [['organizer', 'pilgrim']]])(
    'lets an active row with roles %j pass',
    async (roles) => {
      db().tables.users = [row(ORG, roles)];

      await expect(call(ORG)).resolves.toMatchObject({ organizationId: ORG });
    },
  );

  it('judges the row of the requested company, not another one', async () => {
    db().tables.users = [row(ORG, ['organizer']), row(OTHER, ['app_organizer'])];

    await expect(call(OTHER)).rejects.toBeInstanceOf(OrganizerForbiddenError);
  });

  it('refuses an active admin row without a grant path', async () => {
    db().tables.users = [row(ORG, ['organizer']), row(OTHER, ['admin'])];
    db().tables.users[0]!.status = 'inactive';
    // What the context resolver would answer if it had seen no admin role.
    contextOverride.value = { kind: 'organizer', roles: [] };

    await expect(call(OTHER)).rejects.toBeInstanceOf(OrganizerForbiddenError);
  });

  it('refuses when the account rows cannot be read for the acting context', async () => {
    db().tables.users = [row(ORG, ['admin'])];
    db().failNextSelectFrom = 'users';

    await expect(call(ORG)).rejects.toThrow('acting context');
  });

  it('picks the active organizer row when no company is requested', async () => {
    db().tables.users = [row(OTHER, ['app_organizer']), row(ORG, ['organizer'])];

    await expect(call()).resolves.toMatchObject({ organizationId: ORG });
  });
});
