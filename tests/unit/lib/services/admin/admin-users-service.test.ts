import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

interface UserRow {
  id: string;
  role: string[];
  auth_user_id: string | null;
  created_by: string | null;
  organization: { id: string; company_name: string } | null;
}

let usersFixture: UserRow[] = [];
let guideAuthUserIds: string[] = [];

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => {
      if (table === 'users') {
        return {
          select: (columns: string) => {
            if (columns.startsWith('*')) {
              return {
                order: async () => ({ data: usersFixture, error: null }),
              };
            }
            // fetchCreatorAndAttach: select('id, first_name, last_name, role')
            return {
              eq: (_column: string, value: string) => ({
                maybeSingle: async () => {
                  const found = usersFixture.find((user) => user.id === value);
                  return { data: found ?? null, error: null };
                },
              }),
            };
          },
        };
      }
      if (table === 'guides') {
        return {
          select: async () => ({
            data: guideAuthUserIds.map((authUserId) => ({ auth_user_id: authUserId })),
            error: null,
          }),
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
  }),
}));

beforeEach(() => {
  usersFixture = [
    {
      id: 'user-orphan-guide',
      role: ['guide'],
      auth_user_id: 'auth-orphan-guide',
      created_by: null,
      organization: null,
    },
    {
      id: 'user-valid-guide',
      role: ['guide'],
      auth_user_id: 'auth-valid-guide',
      created_by: null,
      organization: null,
    },
    {
      id: 'user-organizer',
      role: ['organizer'],
      auth_user_id: 'auth-organizer',
      created_by: null,
      organization: null,
    },
  ];
  guideAuthUserIds = ['auth-valid-guide'];
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('TC-ADMIN-04: fetchAdminUsersList filters orphan guides', () => {
  it('excludes a guide-role user with no matching guides row', async () => {
    const { fetchAdminUsersList } = await import('@/lib/services/admin/admin-users-service');

    const { data } = await fetchAdminUsersList();

    const ids = (data ?? []).map((user) => (user as { id: string }).id);
    expect(ids).not.toContain('user-orphan-guide');
    expect(ids).toContain('user-valid-guide');
    expect(ids).toContain('user-organizer');
  });
});
