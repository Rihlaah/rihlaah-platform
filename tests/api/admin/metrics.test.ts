import { NextRequest, NextResponse } from 'next/server';

import { describe, expect, it, vi } from 'vitest';

// requireAdminAuth() itself is covered by TC-ADMIN-06 elsewhere; here we only
// need to bypass it so this test exercises fetchAdminMetrics()'s real
// aggregation logic and the route's wiring around it.
vi.mock('@/lib/services/admin/admin-auth-guard', () => ({
  requireAdminAuth: vi.fn(async () => ({ authorized: true, userId: 'admin-1' })),
}));

// ── Admin client fake ────────────────────────────────────────────────────────
// fetchAdminMetrics() issues five parallel count queries. Each chain resolves
// once awaited (Supabase query builders are themselves thenable).

type Resolver = (value: { count: number; error: null }) => void;

function countChain(count: number) {
  const chain = {
    eq: () => chain,
    contains: () => chain,
    in: () => chain,
    then: (resolve: Resolver) => resolve({ count, error: null }),
  };
  return chain;
}

const ROLE_COUNTS: Record<string, number> = { organizer: 2, pilgrim: 5, guide: 1 };

function usersChain() {
  let role = '';
  const chain = {
    contains: (_column: string, values: string[]) => {
      [role] = values;
      return chain;
    },
    eq: () => chain,
    then: (resolve: Resolver) => resolve({ count: ROLE_COUNTS[role] ?? 0, error: null }),
  };
  return chain;
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => {
      if (table === 'organizations') {
        return { select: () => countChain(3) };
      }
      if (table === 'users') {
        return { select: () => usersChain() };
      }
      if (table === 'trips') {
        return { select: () => countChain(2) };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
  }),
}));

describe('TC-ANALYTICS-01: GET /api/admin/metrics KPI counts', () => {
  it('returns the five active-entity counts from the database', async () => {
    const { GET } = await import('@/app/api/admin/metrics/route');

    const req = new NextRequest('https://preview.test/api/admin/metrics', {
      headers: { authorization: 'Bearer admin-token' },
    });
    const res = await GET(req);

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({
      activeOrganizations: 3,
      activeOrganizers: 2,
      activePilgrims: 5,
      activeReizen: 2,
      activeGuides: 1,
    });
  });

  it('returns the auth guard error response unchanged when unauthorized', async () => {
    const { requireAdminAuth } = await import('@/lib/services/admin/admin-auth-guard');
    vi.mocked(requireAdminAuth).mockResolvedValueOnce({
      authorized: false,
      errorResponse: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    });

    const { GET } = await import('@/app/api/admin/metrics/route');
    const req = new NextRequest('https://preview.test/api/admin/metrics');
    const res = await GET(req);

    expect(res.status).toBe(401);
  });
});
