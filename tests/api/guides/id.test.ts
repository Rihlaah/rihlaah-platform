import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as TripAuthGuard from '@/lib/services/trip/trip-auth-guard';

const GUIDE_ID = 'guide-1';

const assertOrgMembershipMock = vi.fn();
vi.mock('@/lib/services/trip/trip-auth-guard', async () => {
  const actual = await vi.importActual<typeof TripAuthGuard>('@/lib/services/trip/trip-auth-guard');
  return { ...actual, assertOrgMembership: assertOrgMembershipMock };
});

const guideMaybeSingleMock = vi.fn();
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: guideMaybeSingleMock }) }),
    }),
  }),
}));

const deleteGuideMock = vi.fn();
vi.mock('@/lib/services/guide/guide-manage-service', async (importActual) => {
  const actual = await importActual<Record<string, unknown>>();
  return { ...actual, deleteGuide: (...args: unknown[]) => deleteGuideMock(...args) };
});

const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
const { DELETE } = await import('@/app/api/guides/[id]/route');

function makeParams(): { params: Promise<{ id: string }> } {
  return { params: Promise.resolve({ id: GUIDE_ID }) };
}

function makeDeleteRequest(): NextRequest {
  return new NextRequest(`https://preview.test/api/guides/${GUIDE_ID}`, { method: 'DELETE' });
}

beforeEach(() => {
  assertOrgMembershipMock.mockReset();
  guideMaybeSingleMock.mockReset();
  deleteGuideMock.mockReset();
  guideMaybeSingleMock.mockResolvedValue({ data: { organization_id: 'org-1' }, error: null });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('DELETE /api/guides/[id]', () => {
  it('returns 403 and never deletes when the caller is a different organization', async () => {
    assertOrgMembershipMock.mockRejectedValue(new OrgAccessError('Forbidden', 403));

    const res = await DELETE(makeDeleteRequest(), makeParams());

    expect(res.status).toBe(403);
    expect(deleteGuideMock).not.toHaveBeenCalled();
  });

  it('returns 404 when the guide does not exist', async () => {
    guideMaybeSingleMock.mockResolvedValue({ data: null, error: null });

    const res = await DELETE(makeDeleteRequest(), makeParams());

    expect(res.status).toBe(404);
    expect(assertOrgMembershipMock).not.toHaveBeenCalled();
    expect(deleteGuideMock).not.toHaveBeenCalled();
  });

  it('returns 404 when the guide has no organization', async () => {
    guideMaybeSingleMock.mockResolvedValue({ data: { organization_id: null }, error: null });

    const res = await DELETE(makeDeleteRequest(), makeParams());

    expect(res.status).toBe(404);
    expect(deleteGuideMock).not.toHaveBeenCalled();
  });

  it('deletes the guide for a same-org organizer', async () => {
    assertOrgMembershipMock.mockResolvedValue({
      authUserId: 'auth-1',
      dbUserId: 'db-1',
      role: ['organizer'],
      organizationId: 'org-1',
    });
    deleteGuideMock.mockResolvedValue(undefined);

    const res = await DELETE(makeDeleteRequest(), makeParams());

    expect(res.status).toBe(200);
    expect(deleteGuideMock).toHaveBeenCalledWith(GUIDE_ID);
  });
});
