import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createTwoLoginDb, type Row, type TwoLoginDb } from '../../stubs/two-login-db';

// Card #817: blocking or renaming an organizer touches that organizer's own rows
// of that company only, not every row with the same address.

const state = vi.hoisted(() => ({ db: null as unknown }));
const db = () => state.db as TwoLoginDb;

vi.mock('@/lib/supabase/client', () => ({
  supabase: { from: (table: string) => db().client.from(table) },
}));

const { organizerService } = await import('@/lib/repositories/organizer-repository');

const EMAIL = 'fatima@example.test';
const row = (id: string, values: Row): Row => ({
  id,
  email: EMAIL,
  status: 'active',
  first_name: 'Fatima',
  login_app_id: null,
  ...values,
});
const byId = (id: string) => db().tables.users.find((user) => user.id === id);

beforeEach(() => {
  state.db = createTwoLoginDb({ 'org-1': 'demotravel', 'org-2': null });
  const login = db().addLogin('rihlaah', EMAIL);
  const appLogin = db().addLogin('demotravel', EMAIL);
  db().tables.users = [
    row('organizer', { organization_id: 'org-1', auth_user_id: login, role: ['organizer'] }),
    row('pilgrim-in-app', {
      organization_id: 'org-1',
      auth_user_id: appLogin,
      role: ['pilgrim'],
      login_app_id: 'demotravel',
    }),
    row('other-company', { organization_id: 'org-2', auth_user_id: login, role: ['organizer'] }),
  ];
});

describe('updating the status of an organizer', () => {
  it('leaves the app login and the other company alone', async () => {
    const before = ['pilgrim-in-app', 'other-company'].map((id) => ({ ...byId(id) }));

    await organizerService.update('organizer', { status: 'inactive', first_name: 'F.' });

    expect(byId('organizer')).toMatchObject({ status: 'inactive', first_name: 'F.' });
    expect(['pilgrim-in-app', 'other-company'].map(byId)).toEqual(before);
  });

  it.each([
    { auth_user_id: null, organization_id: 'org-1' },
    { auth_user_id: 'login', organization_id: null },
  ])('writes nothing without a login or a company: %j', async (owner) => {
    const before = structuredClone(db().tables.users);

    await organizerService.propagateStatusToUser(owner, { status: 'inactive' });

    expect(db().tables.users).toEqual(before);
  });
});
