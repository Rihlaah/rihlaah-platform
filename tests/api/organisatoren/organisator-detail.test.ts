import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let targetOrganizerRow: { organization_id: string } | null = null;

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: targetOrganizerRow, error: null }),
        }),
      }),
    }),
  }),
}));

const assertOrgMembershipMock = vi.fn();
vi.mock('@/lib/services/trip/trip-auth-guard', async (importActual) => {
  const actual = await importActual<Record<string, unknown>>();
  return {
    ...actual,
    assertOrgMembership: (...args: unknown[]) => assertOrgMembershipMock(...args),
  };
});

const deleteOrganizerMock = vi.fn();
vi.mock('@/lib/services/organization/organizer-manage-service', async (importActual) => {
  const actual = await importActual<Record<string, unknown>>();
  return {
    ...actual,
    deleteOrganizer: (...args: unknown[]) => deleteOrganizerMock(...args),
  };
});

let ipCounter = 0;

function makeRequest(): NextRequest {
  ipCounter += 1;
  return new NextRequest('https://preview.test/api/organisatoren/organizer-1', {
    method: 'DELETE',
    headers: { 'x-forwarded-for': `10.4.0.${ipCounter}` },
  });
}

function makeParams(id: string): { params: Promise<{ id: string }> } {
  return { params: Promise.resolve({ id }) };
}

beforeEach(() => {
  targetOrganizerRow = null;
  assertOrgMembershipMock.mockReset();
  deleteOrganizerMock.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('DELETE /api/organisatoren/[id]', () => {
  it('returns 404 when the organizer does not exist', async () => {
    targetOrganizerRow = null;

    const { DELETE } = await import('@/app/api/organisatoren/[id]/route');
    const res = await DELETE(makeRequest(), makeParams('organizer-1'));

    expect(res.status).toBe(404);
    expect(assertOrgMembershipMock).not.toHaveBeenCalled();
    expect(deleteOrganizerMock).not.toHaveBeenCalled();
  });

  it('returns 403 for a cross-tenant caller and never calls deleteOrganizer', async () => {
    targetOrganizerRow = { organization_id: 'org-victim' };
    const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
    assertOrgMembershipMock.mockRejectedValue(new OrgAccessError('Forbidden', 403));

    const { DELETE } = await import('@/app/api/organisatoren/[id]/route');
    const res = await DELETE(makeRequest(), makeParams('organizer-1'));

    expect(res.status).toBe(403);
    expect(assertOrgMembershipMock).toHaveBeenCalledWith('org-victim');
    expect(deleteOrganizerMock).not.toHaveBeenCalled();
  });

  it('deletes the organizer for a same-org caller', async () => {
    targetOrganizerRow = { organization_id: 'org-a' };
    assertOrgMembershipMock.mockResolvedValue({ organizationId: 'org-a' });
    deleteOrganizerMock.mockResolvedValue('Organizer deleted successfully.');

    const { DELETE } = await import('@/app/api/organisatoren/[id]/route');
    const res = await DELETE(makeRequest(), makeParams('organizer-1'));

    expect(res.status).toBe(200);
    expect(deleteOrganizerMock).toHaveBeenCalledWith('organizer-1');
  });

  it('returns 409 with the Dutch reason when the organizer has registered data', async () => {
    targetOrganizerRow = { organization_id: 'org-a' };
    assertOrgMembershipMock.mockResolvedValue({ organizationId: 'org-a' });
    const { OrganizerHasRegisteredDataError, ORGANIZER_HAS_REGISTERED_DATA_MESSAGE } =
      await import('@/lib/services/organization/organizer-manage-service');
    deleteOrganizerMock.mockRejectedValue(new OrganizerHasRegisteredDataError());

    const { DELETE } = await import('@/app/api/organisatoren/[id]/route');
    const res = await DELETE(makeRequest(), makeParams('organizer-1'));

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: ORGANIZER_HAS_REGISTERED_DATA_MESSAGE });
  });
});
