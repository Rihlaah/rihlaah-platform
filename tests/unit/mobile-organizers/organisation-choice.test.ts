import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createTwoLoginDb, type TwoLoginDb } from '../../stubs/two-login-db';

// Card #817: a row that exists for the app organizer role offers no company on
// the platform and is never picked as "the" users row of a web session.

const OFFICE = 'org-office';
const APP_ONLY = 'org-app-organizer';
const LOGIN = 'login-1';

const state = vi.hoisted(() => ({ db: null as unknown }));
const db = () => state.db as TwoLoginDb;

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    from: (table: string) => db().client.from(table),
    rpc: async () => ({ data: null, error: null }),
  },
}));
vi.mock('@/lib/storage/organization-storage', () => ({ getCurrentOrganizationId: () => null }));

const { userService } = await import('@/lib/repositories/user-repository');
const { getUserData } = await import('@/lib/auth/user-data');

function row(organizationId: string, role: string[]) {
  return {
    id: `row-${organizationId}`,
    organization_id: organizationId,
    auth_user_id: LOGIN,
    email: 'fatima@example.test',
    status: 'active',
    role,
    login_app_id: null,
  };
}

async function offeredCompanies() {
  const organizations = await userService.getUserOrganizations(LOGIN);
  return organizations.map((organization) => organization.organization_id);
}

beforeEach(() => {
  state.db = createTwoLoginDb({ [OFFICE]: null, [APP_ONLY]: null });
  db().tables.organizations = [
    { id: OFFICE, company_name: 'Office' },
    { id: APP_ONLY, company_name: 'App only' },
  ];
});

describe('organisation choice on the platform', () => {
  it.each([[['app_organizer']], [['app_organizer', 'guide']]])(
    'does not offer a company where the row holds only %j',
    async (roles) => {
      db().tables.users = [row(APP_ONLY, roles), row(OFFICE, ['organizer'])];

      expect(await offeredCompanies()).toEqual([OFFICE]);
    },
  );

  it('keeps a company where the person is also a pilgrim', async () => {
    db().tables.users = [row(APP_ONLY, ['app_organizer', 'pilgrim'])];

    expect(await offeredCompanies()).toEqual([APP_ONLY]);
  });

  it('keeps a begeleider row as before', async () => {
    db().tables.users = [row(OFFICE, ['guide'])];

    expect(await offeredCompanies()).toEqual([OFFICE]);
  });

  it('reads the users row of the one offered company, not the app organizer row', async () => {
    db().tables.users = [row(APP_ONLY, ['app_organizer']), row(OFFICE, ['organizer'])];

    expect((await getUserData(LOGIN))?.organization_id).toBe(OFFICE);
  });
});
