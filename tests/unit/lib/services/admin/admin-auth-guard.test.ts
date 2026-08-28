import { beforeEach, describe, expect, it, vi } from 'vitest';

const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;

// ── Anon Supabase client fake ────────────────────────────────────────────────
// requireAdminAuth() verifies the bearer token via a fresh `createClient(...)`
// call (@supabase/supabase-js), then looks up the caller's role via the admin
// client. Both are faked independently below.

const getUserMock = vi.fn();

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ auth: { getUser: getUserMock } }),
}));

const userRoleState: { role: string[] | null } = { role: null };

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          single: async () =>
            userRoleState.role
              ? { data: { role: userRoleState.role }, error: null }
              : { data: null, error: { message: 'not found' } },
        }),
      }),
    }),
  }),
}));

const { requireAdminAuth } = await import('@/lib/services/admin/admin-auth-guard');

beforeEach(() => {
  getUserMock.mockReset();
  userRoleState.role = null;
});

describe('TC-ADMIN-06: requireAdminAuth blocks non-admin callers', () => {
  it('returns 401 when no Authorization header is present', async () => {
    const result = await requireAdminAuth(null);

    expect(result.authorized).toBe(false);
    if (!result.authorized) {
      expect(result.errorResponse.status).toBe(HTTP_UNAUTHORIZED);
      const body = await result.errorResponse.json();
      expect(body.error).toBe('Unauthorized - No authorization token found');
    }
  });

  it('returns 401 when the bearer token does not resolve to a user', async () => {
    getUserMock.mockResolvedValue({ data: { user: null }, error: { message: 'invalid token' } });

    const result = await requireAdminAuth('Bearer bad-token');

    expect(result.authorized).toBe(false);
    if (!result.authorized) {
      expect(result.errorResponse.status).toBe(HTTP_UNAUTHORIZED);
    }
  });

  it('returns 403 for a valid organizer token (non-admin role)', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'organizer-1' } }, error: null });
    userRoleState.role = ['organizer'];

    const result = await requireAdminAuth('Bearer organizer-token');

    expect(result.authorized).toBe(false);
    if (!result.authorized) {
      expect(result.errorResponse.status).toBe(HTTP_FORBIDDEN);
      const body = await result.errorResponse.json();
      expect(body.error).toBe('Unauthorized - Admin access required');
    }
  });

  it('returns 403 for a valid pilgrim token (non-admin role)', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'pilgrim-1' } }, error: null });
    userRoleState.role = ['pilgrim'];

    const result = await requireAdminAuth('Bearer pilgrim-token');

    expect(result.authorized).toBe(false);
    if (!result.authorized) {
      expect(result.errorResponse.status).toBe(HTTP_FORBIDDEN);
    }
  });

  it('authorizes a valid admin bearer token', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'admin-1' } }, error: null });
    userRoleState.role = ['admin'];

    const result = await requireAdminAuth('Bearer admin-token');

    expect(result.authorized).toBe(true);
    if (result.authorized) {
      expect(result.userId).toBe('admin-1');
    }
  });
});
