import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUserMock = vi.fn();
const rpcMock = vi.fn();

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: (...args: unknown[]) => getUserMock(...args) },
    rpc: (...args: unknown[]) => rpcMock(...args),
  }),
}));

beforeEach(() => {
  getUserMock.mockReset();
  rpcMock.mockReset();
  getUserMock.mockResolvedValue({ data: { user: { id: 'auth-admin' } }, error: null });
});

describe('GET /api/admin-org-session/organizations', () => {
  it('returns 401 when there is no session', async () => {
    getUserMock.mockResolvedValue({ data: { user: null }, error: null });

    const { GET } = await import('@/app/api/admin-org-session/organizations/route');
    const res = await GET();

    expect(res.status).toBe(401);
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('maps rows to camelCase organizations', async () => {
    rpcMock.mockResolvedValue({
      data: [
        { id: 'org-1', company_name: 'Umrah Travel', status: 'active' },
        { id: 'org-2', company_name: 'Regressie Travello', status: 'pending' },
      ],
      error: null,
    });

    const { GET } = await import('@/app/api/admin-org-session/organizations/route');
    const res = await GET();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      organizations: [
        { id: 'org-1', companyName: 'Umrah Travel', status: 'active' },
        { id: 'org-2', companyName: 'Regressie Travello', status: 'pending' },
      ],
    });
    expect(rpcMock).toHaveBeenCalledWith('list_organizations_for_admin_picker');
  });

  it('returns 403 for a 42501 rpc error (not an admin, or already holds a grant)', async () => {
    rpcMock.mockResolvedValue({ data: null, error: { code: '42501', message: 'denied' } });

    const { GET } = await import('@/app/api/admin-org-session/organizations/route');
    const res = await GET();

    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'Forbidden' });
  });

  it('returns 500 for any other rpc error', async () => {
    rpcMock.mockResolvedValue({ data: null, error: { code: 'XX000', message: 'boom' } });

    const { GET } = await import('@/app/api/admin-org-session/organizations/route');
    const res = await GET();

    expect(res.status).toBe(500);
  });
});
