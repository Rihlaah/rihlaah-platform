import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const requireAdminAuthMock = vi.fn();
vi.mock('@/lib/services/admin/admin-auth-guard', () => ({
  requireAdminAuth: (...args: unknown[]) => requireAdminAuthMock(...args),
}));

const fetchAdminFinanceDataMock = vi.fn();
vi.mock('@/lib/services/admin/admin-finance-service', () => ({
  fetchAdminFinanceData: (...args: unknown[]) => fetchAdminFinanceDataMock(...args),
}));

function makeRequest(query: string): NextRequest {
  return new NextRequest(`https://preview.test/api/admin/finance${query}`);
}

beforeEach(() => {
  requireAdminAuthMock.mockReset();
  fetchAdminFinanceDataMock.mockReset();
  requireAdminAuthMock.mockResolvedValue({ authorized: true, userId: 'admin-1' });
  fetchAdminFinanceDataMock.mockResolvedValue({ data: [] });
});

describe('TC-ANALYTICS-03: GET /api/admin/finance parameter validation', () => {
  const invalidCases: Array<{ label: string; query: string }> = [
    { label: 'month below minimum (0)', query: '?month=0&year=2026' },
    { label: 'month above maximum (13)', query: '?month=13&year=2026' },
    { label: 'year below minimum (2019)', query: '?month=6&year=2019' },
    { label: 'year above maximum (2101)', query: '?month=6&year=2101' },
  ];

  for (const { label, query } of invalidCases) {
    it(`returns 400 for ${label}`, async () => {
      const { GET } = await import('@/app/api/admin/finance/route');
      const res = await GET(makeRequest(query));

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe('Valid month (1-12) and year are required');
      expect(fetchAdminFinanceDataMock).not.toHaveBeenCalled();
    });
  }

  it('returns 400 when month/year are missing entirely', async () => {
    const { GET } = await import('@/app/api/admin/finance/route');
    const res = await GET(makeRequest(''));

    expect(res.status).toBe(400);
    expect(fetchAdminFinanceDataMock).not.toHaveBeenCalled();
  });

  it('returns 200 with organisation finance data for a valid month and year', async () => {
    fetchAdminFinanceDataMock.mockResolvedValue({ data: [{ organization_id: 'org-a' }] });

    const { GET } = await import('@/app/api/admin/finance/route');
    const res = await GET(makeRequest('?month=6&year=2026'));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.data)).toBe(true);
    expect(fetchAdminFinanceDataMock).toHaveBeenCalledWith({ month: 6, year: 2026 });
  });

  it('rejects invalid params before checking admin authorization', async () => {
    requireAdminAuthMock.mockClear();

    const { GET } = await import('@/app/api/admin/finance/route');
    await GET(makeRequest('?month=0&year=2026'));

    expect(requireAdminAuthMock).not.toHaveBeenCalled();
  });
});
