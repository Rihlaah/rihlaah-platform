import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createTwoLoginDb, type Row, type TwoLoginDb } from '../../stubs/two-login-db';

// Card #817: the rollback of a failed begeleider only removes a login that no
// row outside this request uses, and keeps it when that cannot be established.

const state = vi.hoisted(() => ({ db: null as unknown }));
const db = () => state.db as TwoLoginDb;

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => db().client }));

const { createdLoginInUse } = await import('@/lib/services/guide/guide-profile-creator');

const LOGIN = 'login-new';
const OWN_ROW = 'row-of-this-request';
const inUse = () => createdLoginInUse({ authUserId: LOGIN, ownUserRowId: OWN_ROW });

function store(table: string, row: Row) {
  (db().tables[table] ??= []).push({ auth_user_id: LOGIN, ...row });
}

beforeEach(() => {
  state.db = createTwoLoginDb({});
});

it('is unused when only the users row of this request holds it', async () => {
  store('users', { id: OWN_ROW });

  expect(await inUse()).toBe(false);
});

describe.each(['pilgrims', 'guides', 'users'])('a %s row not made by this request', (table) => {
  it('keeps the login, also when it is in another organization', async () => {
    store(table, { id: 'other-row', organization_id: 'org-elsewhere' });

    expect(await inUse()).toBe(true);
  });

  it('is assumed when the query fails', async () => {
    db().failSelectFrom = table;

    expect(await inUse()).toBe(true);
  });
});

it('counts every users row when this request inserted none', async () => {
  store('users', { id: OWN_ROW });

  expect(await createdLoginInUse({ authUserId: LOGIN, ownUserRowId: null })).toBe(true);
});
