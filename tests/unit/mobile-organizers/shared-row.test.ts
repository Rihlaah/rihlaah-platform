import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createTwoLoginDb, type Row, type TwoLoginDb } from '../../stubs/two-login-db';

import type * as ProvisionAccountModule from '@/lib/auth/provision-account';

// Card #817: what other flows do with a person who is also a mobile organizer.

const ORG = 'org-own-app';
const APP = 'demotravel';
const EMAIL = 'fatima@example.test';

const state = vi.hoisted(() => ({ db: null as unknown }));
const db = () => state.db as TwoLoginDb;
const provision = vi.fn((input: Parameters<TwoLoginDb['provision']>[0]) => db().provision(input));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => db().client }));
vi.mock('@/lib/auth/provision-account', async (importOriginal) => ({
  ...(await importOriginal<typeof ProvisionAccountModule>()),
  provisionAccount: (input: Parameters<TwoLoginDb['provision']>[0]) => provision(input),
}));
vi.mock('@/lib/services/organization/organizer-manage-service', () => ({
  assertOrganizerLimitNotReached: async () => undefined,
}));
vi.mock('@/lib/services/auth/organizer-activation-service', () => ({
  sendOrganizerActivationToUser: async () => ({ success: true }),
}));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: vi.fn() }));

const { addOrganizer } = await import('@/lib/services/auth/add-organizer-service');
const { deletePilgrim } = await import('@/lib/services/pilgrim/pilgrim-delete-service');

function userRow(role: string[], patch: Row = {}) {
  return {
    id: 'row-1',
    organization_id: ORG,
    auth_user_id: db().addLogin(APP, EMAIL),
    email: EMAIL,
    status: 'active',
    role,
    login_app_id: APP,
    ...patch,
  };
}

beforeEach(() => {
  state.db = createTwoLoginDb({ [ORG]: APP });
  provision.mockClear();
});

describe('adding an organizer who is a mobile organizer', () => {
  it('is refused before any login is made', async () => {
    db().tables.users = [userRow(['app_organizer'])];
    const input = {
      organization_id: ORG,
      first_name: 'Fatima',
      last_name: 'Ali',
      email: EMAIL.toUpperCase(),
      mobile: '',
      status: 'active' as const,
    };

    await expect(
      addOrganizer(input, { authUserId: 'actor', actorId: 'actor-row' } as never),
    ).rejects.toMatchObject({ name: 'AccountRowConflictError' });
    expect(provision).not.toHaveBeenCalled();
    expect(db().users(ORG)).toHaveLength(1);
  });
});

describe('deleting a pilgrim', () => {
  async function deleteWithRoles(role: string[]) {
    const row = userRow(role);
    db().tables.users = [row];
    db().tables.pilgrims = [
      { id: 'pilgrim-1', organization_id: ORG, auth_user_id: row.auth_user_id },
    ];
    db().tables.room_assignments = [];
    await deletePilgrim('pilgrim-1');
    return db().users(ORG);
  }

  it('keeps the mobile organizer role of the same row', async () => {
    const rows = await deleteWithRoles(['pilgrim', 'app_organizer']);

    expect(rows).toEqual([expect.objectContaining({ role: ['app_organizer'], status: 'active' })]);
  });

  it('reports a failure when the pilgrim role could not be taken off the row', async () => {
    db().failUpdateOf = 'users';

    await expect(deleteWithRoles(['pilgrim', 'app_organizer'])).rejects.toThrow('update failed');
  });

  it('still removes the row of a pilgrim without that role', async () => {
    expect(await deleteWithRoles(['pilgrim'])).toEqual([]);
  });
});
