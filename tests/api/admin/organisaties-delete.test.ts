import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { OrganizationNotFoundError } from '@/lib/services/organization/organization-manage-service';

const deleteOrganizationMock = vi.fn();
// Keep the real module (so OrganizationNotFoundError stays a real class for the
// route's instanceof check) but swap deleteOrganization for a spy.
vi.mock('@/lib/services/organization/organization-manage-service', async (importActual) => {
  const actual = await importActual<Record<string, unknown>>();
  return {
    ...actual,
    deleteOrganization: (...args: unknown[]) => deleteOrganizationMock(...args),
  };
});

const getUserMock = vi.fn();
vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: getUserMock },
  }),
}));

const maybeSingleMock = vi.fn();
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: maybeSingleMock }),
      }),
    }),
  }),
}));

let ipCounter = 0;

function makeRequest(id: string): NextRequest {
  ipCounter += 1;
  return new NextRequest(`https://preview.test/api/admin/organisaties/${id}`, {
    method: 'DELETE',
    headers: { 'x-forwarded-for': `10.1.0.${ipCounter}` },
  });
}

function makeParams(id: string): { params: Promise<{ id: string }> } {
  return { params: Promise.resolve({ id }) };
}

beforeEach(() => {
  deleteOrganizationMock.mockReset();
  getUserMock.mockReset();
  maybeSingleMock.mockReset();
  getUserMock.mockResolvedValue({ data: { user: { id: 'auth-1' } } });
  maybeSingleMock.mockResolvedValue({ data: { id: 'db-user-1', role: ['admin'] }, error: null });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('DELETE /api/admin/organisaties/[id]', () => {
  it('returns 403 when the caller is not an admin', async () => {
    maybeSingleMock.mockResolvedValueOnce({
      data: { id: 'db-user-1', role: ['organizer'] },
      error: null,
    });

    const { DELETE } = await import('@/app/api/admin/organisaties/[id]/route');
    const res = await DELETE(makeRequest('org-1'), makeParams('org-1'));

    expect(res.status).toBe(403);
    expect(deleteOrganizationMock).not.toHaveBeenCalled();
  });

  it('deletes the organization and returns 200', async () => {
    deleteOrganizationMock.mockResolvedValue(undefined);

    const { DELETE } = await import('@/app/api/admin/organisaties/[id]/route');
    const res = await DELETE(makeRequest('org-1'), makeParams('org-1'));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ success: true });
    expect(deleteOrganizationMock).toHaveBeenCalledWith('org-1');
  });

  it('returns 404 when the organization does not exist', async () => {
    deleteOrganizationMock.mockRejectedValue(new OrganizationNotFoundError('org-x'));

    const { DELETE } = await import('@/app/api/admin/organisaties/[id]/route');
    const res = await DELETE(makeRequest('org-x'), makeParams('org-x'));

    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error).toBe('Organization not found');
  });

  it('returns 400 when the id is empty and never calls the service', async () => {
    const { DELETE } = await import('@/app/api/admin/organisaties/[id]/route');
    const res = await DELETE(makeRequest(''), makeParams(''));

    expect(res.status).toBe(400);
    expect(deleteOrganizationMock).not.toHaveBeenCalled();
  });

  it('returns a generic 500 without leaking internal details', async () => {
    deleteOrganizationMock.mockRejectedValue(new Error('internal detail that must not leak'));

    const { DELETE } = await import('@/app/api/admin/organisaties/[id]/route');
    const res = await DELETE(makeRequest('org-1'), makeParams('org-1'));

    expect(res.status).toBe(500);
    const body = await res.json();
    expect(JSON.stringify(body)).not.toContain('internal detail');
  });
});
