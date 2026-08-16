import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

interface UserRow {
  id: string;
  organization_id: string;
  role: string[];
  auth_user_id: string;
}

let authUser: { id: string } | null = null;
let userRows: UserRow[] = [];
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
      auth_user_id: REQUESTING_AUTH_ID,
    },
    {
      id: 'user-org-b-pilgrim',
      organization_id: ORG_B,
      role: ['pilgrim'],
      auth_user_id: 'auth-org-b-pilgrim',
    },
  ];
  updateMock.mockClear();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('TC-PROFILE-04: updatePilgrimUserStatus cross-organisation guard', () => {
  // KNOWN BUG (found while writing this coverage, not fixed here — see
  // .claude/rules re: report-only): the allow-list gate checks
  // hasRole(role, 'organizer') (English, matches the real DB role value —
  // see CLAUDE.md naming convention), but the cross-org block a few lines
  // later checks hasRole(role, 'organisator') (Dutch spelling). No real
  // account ever has the Dutch string in `role`, so for every actual
  // organizer caller this condition is always false and the cross-org guard
  // never fires. The spec (TC-PROFILE-04) expects `success: false`; actual
  // behavior for a genuine 'organizer' role is `success: true` — an
  // organizer from org A can currently change the status of a pilgrim in
  // org B. This test pins the *current* (buggy) behavior.
  it('BUG: cross-org guard does not block an organizer (role check typo lets it through)', async () => {
    const { updatePilgrimUserStatus } =
      await import('@/lib/services/pilgrim/update-status-service');

    const result = await updatePilgrimUserStatus('user-org-b-pilgrim', 'inactive');

    expect(result.success).toBe(true);
    expect(updateMock).toHaveBeenCalled();
  });

  it('allows an organizer to update a pilgrim within their own organisation', async () => {
    userRows.push({
      id: 'user-org-a-pilgrim',
      organization_id: ORG_A,
      role: ['pilgrim'],
      auth_user_id: 'auth-org-a-pilgrim',
    });

    const { updatePilgrimUserStatus } =
      await import('@/lib/services/pilgrim/update-status-service');

    const result = await updatePilgrimUserStatus('user-org-a-pilgrim', 'inactive');

    expect(result.success).toBe(true);
    expect(updateMock).toHaveBeenCalled();
  });

  it('rejects a caller with neither organizer nor admin role', async () => {
    authUser = { id: 'auth-plain-pilgrim' };
    userRows.push({
      id: 'user-plain-pilgrim',
      organization_id: ORG_A,
      role: ['pilgrim'],
      auth_user_id: 'auth-plain-pilgrim',
    });

    const { updatePilgrimUserStatus } =
      await import('@/lib/services/pilgrim/update-status-service');

    const result = await updatePilgrimUserStatus('user-org-b-pilgrim', 'inactive');

    expect(result.success).toBe(false);
    expect(result.message).toContain('Alleen organisatoren en admins');
    expect(updateMock).not.toHaveBeenCalled();
  });
});
