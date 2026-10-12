import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUserMock = vi.fn();
const rpcMock = vi.fn();

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: (...args: unknown[]) => getUserMock(...args) },
    rpc: (...args: unknown[]) => rpcMock(...args),
  }),
}));

function makeRequest(method: 'GET' | 'POST' | 'DELETE', body?: unknown): NextRequest {
  return new NextRequest('https://preview.test/api/admin-org-session', {
    method,
    headers: {
      'content-type': 'application/json',
      ...(method === 'POST' ? { 'x-real-ip': '203.0.113.5', 'user-agent': 'vitest' } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

beforeEach(() => {
  getUserMock.mockReset();
  rpcMock.mockReset();
  getUserMock.mockResolvedValue({ data: { user: { id: 'auth-admin' } }, error: null });
});

describe('GET /api/admin-org-session', () => {
  it('returns 401 when there is no session', async () => {
    getUserMock.mockResolvedValue({ data: { user: null }, error: null });

    const { GET } = await import('@/app/api/admin-org-session/route');
    const res = await GET();

    expect(res.status).toBe(401);
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('returns grant: null when there is no active grant', async () => {
    rpcMock.mockResolvedValue({ data: [], error: null });

    const { GET } = await import('@/app/api/admin-org-session/route');
    const res = await GET();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ grant: null });
    expect(rpcMock).toHaveBeenCalledWith('current_admin_org_session');
  });

  it('maps the active grant row to camelCase', async () => {
    rpcMock.mockResolvedValue({
      data: [
        {
          session_id: 'session-1',
          organization_id: 'org-1',
          company_name: 'Umrah Travel',
          started_at: '2026-10-01T00:00:00Z',
          expires_at: '2026-10-01T01:00:00Z',
        },
      ],
      error: null,
    });

    const { GET } = await import('@/app/api/admin-org-session/route');
    const res = await GET();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      grant: {
        sessionId: 'session-1',
        organizationId: 'org-1',
        companyName: 'Umrah Travel',
        startedAt: '2026-10-01T00:00:00Z',
        expiresAt: '2026-10-01T01:00:00Z',
      },
    });
  });

  it('returns 500 on an unexpected rpc error', async () => {
    rpcMock.mockResolvedValue({ data: null, error: { code: 'XX000', message: 'boom' } });

    const { GET } = await import('@/app/api/admin-org-session/route');
    const res = await GET();

    expect(res.status).toBe(500);
  });
});

describe('POST /api/admin-org-session', () => {
  it('returns 401 when there is no session', async () => {
    getUserMock.mockResolvedValue({ data: { user: null }, error: null });

    const { POST } = await import('@/app/api/admin-org-session/route');
    const res = await POST(makeRequest('POST', { organizationId: 'not-checked' }));

    expect(res.status).toBe(401);
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('returns 400 for an invalid organizationId', async () => {
    const { POST } = await import('@/app/api/admin-org-session/route');
    const res = await POST(makeRequest('POST', { organizationId: 'not-a-uuid' }));

    expect(res.status).toBe(400);
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('calls the rpc with p_ip from x-real-ip and p_user_agent, and returns the grant', async () => {
    rpcMock.mockResolvedValue({
      data: [
        {
          session_id: 'session-1',
          organization_id: '11111111-1111-4111-8111-111111111111',
          company_name: 'Umrah Travel',
          expires_at: '2026-10-01T01:00:00Z',
        },
      ],
      error: null,
    });

    const { POST } = await import('@/app/api/admin-org-session/route');
    const res = await POST(
      makeRequest('POST', { organizationId: '11111111-1111-4111-8111-111111111111' }),
    );

    expect(res.status).toBe(200);
    expect(rpcMock).toHaveBeenCalledWith('start_admin_org_session', {
      p_organization_id: '11111111-1111-4111-8111-111111111111',
      p_ip: '203.0.113.5',
      p_user_agent: 'vitest',
    });
    expect(await res.json()).toEqual({
      grant: {
        sessionId: 'session-1',
        organizationId: '11111111-1111-4111-8111-111111111111',
        companyName: 'Umrah Travel',
        expiresAt: '2026-10-01T01:00:00Z',
      },
    });
  });

  it('falls back to p_ip: null when x-real-ip is absent (never parses x-forwarded-for)', async () => {
    rpcMock.mockResolvedValue({
      data: [
        {
          session_id: 'session-1',
          organization_id: '11111111-1111-4111-8111-111111111111',
          company_name: 'Umrah Travel',
          expires_at: '2026-10-01T01:00:00Z',
        },
      ],
      error: null,
    });

    const req = new NextRequest('https://preview.test/api/admin-org-session', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-forwarded-for': '198.51.100.9',
      },
      body: JSON.stringify({ organizationId: '11111111-1111-4111-8111-111111111111' }),
    });

    const { POST } = await import('@/app/api/admin-org-session/route');
    await POST(req);

    expect(rpcMock).toHaveBeenCalledWith(
      'start_admin_org_session',
      expect.objectContaining({ p_ip: null }),
    );
  });

  it('returns 403 for a 42501 rpc error', async () => {
    rpcMock.mockResolvedValue({ data: null, error: { code: '42501', message: 'denied' } });

    const { POST } = await import('@/app/api/admin-org-session/route');
    const res = await POST(
      makeRequest('POST', { organizationId: '11111111-1111-4111-8111-111111111111' }),
    );

    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'Forbidden' });
  });

  it('returns 404 for a P0002 rpc error', async () => {
    rpcMock.mockResolvedValue({ data: null, error: { code: 'P0002', message: 'not found' } });

    const { POST } = await import('@/app/api/admin-org-session/route');
    const res = await POST(
      makeRequest('POST', { organizationId: '11111111-1111-4111-8111-111111111111' }),
    );

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'Organization not found' });
  });

  it('returns 500 for any other rpc error', async () => {
    rpcMock.mockResolvedValue({ data: null, error: { code: 'XX000', message: 'boom' } });

    const { POST } = await import('@/app/api/admin-org-session/route');
    const res = await POST(
      makeRequest('POST', { organizationId: '11111111-1111-4111-8111-111111111111' }),
    );

    expect(res.status).toBe(500);
  });
});

describe('DELETE /api/admin-org-session', () => {
  it('returns 401 when there is no session', async () => {
    getUserMock.mockResolvedValue({ data: { user: null }, error: null });

    const { DELETE } = await import('@/app/api/admin-org-session/route');
    const res = await DELETE();

    expect(res.status).toBe(401);
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('returns the ended count', async () => {
    rpcMock.mockResolvedValue({ data: 1, error: null });

    const { DELETE } = await import('@/app/api/admin-org-session/route');
    const res = await DELETE();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ended: 1 });
    expect(rpcMock).toHaveBeenCalledWith('end_admin_org_session');
  });

  it('returns 500 when the rpc errors', async () => {
    rpcMock.mockResolvedValue({ data: null, error: { code: 'XX000', message: 'boom' } });

    const { DELETE } = await import('@/app/api/admin-org-session/route');
    const res = await DELETE();

    expect(res.status).toBe(500);
  });
});
