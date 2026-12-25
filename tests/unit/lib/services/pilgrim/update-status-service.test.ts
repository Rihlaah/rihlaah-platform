import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as ActingContextModule from '@/lib/auth/acting-context';
import type { ActingContext } from '@/lib/auth/acting-context';

interface UserRow {
  login_app_id: string | null;
  status: string;
  id: string;
  organization_id: string;
  role: string[];
  auth_user_id: string;
}

let authUser: { id: string } | null = null;
let userRows: UserRow[] = [];
let actingContext: ActingContext = { kind: 'organizer', roles: ['organizer'] };

vi.mock('@/lib/auth/acting-context', async (importOriginal) => ({
  ...(await importOriginal<typeof ActingContextModule>()),
  resolveActingContext: async () => actingContext,
}));
const updateMock = vi.fn(() => ({ eq: () => Promise.resolve({ error: null }) }));

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: vi.fn(async () => ({
    auth: {
      getUser: vi.fn(async () => ({ data: { user: authUser }, error: null })),
    },
  })),
}));

function matchUserRow(field: 'auth_user_id' | 'id', value: string): UserRow | undefined {
  return userRows.find((row) => row[field] === value);
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: vi.fn(() => ({
    from: (table: string) => {
      if (table !== 'users') {
        throw new Error(`Unexpected table: ${table}`);
      }
      return {
        select: () => ({
          eq: (field: 'auth_user_id' | 'id', value: string) => ({
            single: async () => {
              const found = matchUserRow(field, value);
              return found
                ? { data: found, error: null }
                : { data: null, error: { code: 'PGRST116', message: 'no row' } };
            },
            then: (resolve: (answer: { data: UserRow[]; error: null }) => unknown) =>
              resolve({ data: userRows.filter((row) => row[field] === value), error: null }),
          }),
        }),
        update: updateMock,
      };
    },
  })),
}));

const ORG_A = 'org-a';
const ORG_B = 'org-b';
const REQUESTING_AUTH_ID = 'auth-org-a-organizer';

beforeEach(() => {
  authUser = { id: REQUESTING_AUTH_ID };
  userRows = [
    {
      id: 'user-org-a',
      organization_id: ORG_A,
      role: ['organizer'],
      login_app_id: null,
      status: 'active',
      auth_user_id: REQUESTING_AUTH_ID,
    },
    {
      id: 'user-org-b-pilgrim',
      organization_id: ORG_B,
      role: ['pilgrim'],
      login_app_id: null,
      status: 'active',
      auth_user_id: 'auth-org-b-pilgrim',
    },
  ];
  updateMock.mockClear();
  actingContext = { kind: 'organizer', roles: ['organizer'] };
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('TC-PROFILE-04: updatePilgrimUserStatus cross-organisation guard', () => {
  // Was pinned as a known bug: the cross-org block checked the pre-rename
  // 'organisator' while the DB stores 'organizer', so hasRole never matched
  // and the guard never fired. Now asserts the spec'd behaviour.
  it('blocks an organizer from changing a pilgrim in another organisation', async () => {
    const { updatePilgrimUserStatus } =
      await import('@/lib/services/pilgrim/update-status-service');

    const result = await updatePilgrimUserStatus('user-org-b-pilgrim', 'inactive');

    expect(result.success).toBe(false);
    expect(result.message).toContain('andere organisaties');
    expect(updateMock).not.toHaveBeenCalled();
  });

  // Card #281: an admin without an org grant gets nothing on the platform.
  it('refuses an admin updating a pilgrim in another organisation', async () => {
    actingContext = { kind: 'admin-no-grant' };
    authUser = { id: 'auth-admin' };
    userRows.push({
      id: 'user-admin',
      organization_id: ORG_A,
      role: ['admin'],
      login_app_id: null,
      status: 'active',
      auth_user_id: 'auth-admin',
    });

    const { updatePilgrimUserStatus } =
      await import('@/lib/services/pilgrim/update-status-service');

    const result = await updatePilgrimUserStatus('user-org-b-pilgrim', 'inactive');

    expect(result.success).toBe(false);
    expect(updateMock).not.toHaveBeenCalled();
  });

  // role is a text[]; an account can hold both. Holding admin means acting
  // only through an org grant, even for its own organization's pilgrims.
  it('refuses an admin who also holds the organizer role', async () => {
    actingContext = { kind: 'admin-no-grant' };
    authUser = { id: 'auth-admin-organizer' };
    userRows.push({
      id: 'user-admin-organizer',
      organization_id: ORG_A,
      role: ['organizer', 'admin'],
      login_app_id: null,
      status: 'active',
      auth_user_id: 'auth-admin-organizer',
    });

    const { updatePilgrimUserStatus } =
      await import('@/lib/services/pilgrim/update-status-service');

    const result = await updatePilgrimUserStatus('user-org-b-pilgrim', 'inactive');

    expect(result.success).toBe(false);
    expect(result.message).toContain('gebruikersprofiel');
    expect(updateMock).not.toHaveBeenCalled();
  });

  it('allows an admin to update a pilgrim of the org it acts for', async () => {
    actingContext = { kind: 'admin-as-org', organizationId: ORG_B, adminUserId: 'user-admin' };
    authUser = { id: 'auth-admin' };

    const { updatePilgrimUserStatus } =
      await import('@/lib/services/pilgrim/update-status-service');

    const result = await updatePilgrimUserStatus('user-org-b-pilgrim', 'inactive');

    expect(result.success).toBe(true);
    expect(updateMock).toHaveBeenCalled();
  });

  it('refuses an admin updating a pilgrim outside the org it acts for', async () => {
    actingContext = { kind: 'admin-as-org', organizationId: ORG_A, adminUserId: 'user-admin' };
    authUser = { id: 'auth-admin' };

    const { updatePilgrimUserStatus } =
      await import('@/lib/services/pilgrim/update-status-service');

    const result = await updatePilgrimUserStatus('user-org-b-pilgrim', 'inactive');

    expect(result.success).toBe(false);
    expect(result.message).toContain('andere organisaties');
    expect(updateMock).not.toHaveBeenCalled();
  });

  it('allows an organizer to update a pilgrim within their own organisation', async () => {
    userRows.push({
      id: 'user-org-a-pilgrim',
      organization_id: ORG_A,
      role: ['pilgrim'],
      login_app_id: null,
      status: 'active',
      auth_user_id: 'auth-org-a-pilgrim',
    });

    const { updatePilgrimUserStatus } =
      await import('@/lib/services/pilgrim/update-status-service');

    const result = await updatePilgrimUserStatus('user-org-a-pilgrim', 'inactive');

    expect(result.success).toBe(true);
    expect(updateMock).toHaveBeenCalled();
  });

  it('rejects a caller without the organizer role', async () => {
    authUser = { id: 'auth-plain-pilgrim' };
    userRows.push({
      id: 'user-plain-pilgrim',
      organization_id: ORG_A,
      role: ['pilgrim'],
      login_app_id: null,
      status: 'active',
      auth_user_id: 'auth-plain-pilgrim',
    });

    const { updatePilgrimUserStatus } =
      await import('@/lib/services/pilgrim/update-status-service');

    const result = await updatePilgrimUserStatus('user-org-b-pilgrim', 'inactive');

    expect(result.success).toBe(false);
    expect(result.message).toContain('Alleen organisatoren mogen');
    expect(updateMock).not.toHaveBeenCalled();
  });
});
