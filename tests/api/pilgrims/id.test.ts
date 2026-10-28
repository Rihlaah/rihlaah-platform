import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as TripAuthGuard from '@/lib/services/trip/trip-auth-guard';

const PILGRIM_ID = 'pilgrim-1';
const HTTP_CONFLICT = 409;

const assertOrgMembershipMock = vi.fn();
vi.mock('@/lib/services/trip/trip-auth-guard', async () => {
  const actual = await vi.importActual<typeof TripAuthGuard>('@/lib/services/trip/trip-auth-guard');
  return { ...actual, assertOrgMembership: assertOrgMembershipMock };
});

const pilgrimMaybeSingleMock = vi.fn();
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: pilgrimMaybeSingleMock }) }),
    }),
  }),
}));

const deletePilgrimMock = vi.fn();
vi.mock('@/lib/services/pilgrim/pilgrim-delete-service', async (importActual) => {
  const actual = await importActual<Record<string, unknown>>();
  return { ...actual, deletePilgrim: (...args: unknown[]) => deletePilgrimMock(...args) };
});

const updatePilgrimMock = vi.fn();
vi.mock('@/lib/services/pilgrim/pilgrim-update-service', () => ({
  updatePilgrim: (...args: unknown[]) => updatePilgrimMock(...args),
}));

const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
const { PATCH, DELETE } = await import('@/app/api/pilgrims/[id]/route');

function makeParams(): { params: Promise<{ id: string }> } {
  return { params: Promise.resolve({ id: PILGRIM_ID }) };
}

function makePatchRequest(body: unknown): NextRequest {
  return new NextRequest(`https://preview.test/api/pilgrims/${PILGRIM_ID}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function makeDeleteRequest(): NextRequest {
  return new NextRequest(`https://preview.test/api/pilgrims/${PILGRIM_ID}`, { method: 'DELETE' });
}

function mockSameOrgMember(): void {
  assertOrgMembershipMock.mockResolvedValue({
    authUserId: 'auth-1',
    dbUserId: 'db-1',
    role: ['organizer'],
    organizationId: 'org-1',
  });
}

beforeEach(() => {
  assertOrgMembershipMock.mockReset();
  pilgrimMaybeSingleMock.mockReset();
  deletePilgrimMock.mockReset();
  updatePilgrimMock.mockReset();
  pilgrimMaybeSingleMock.mockResolvedValue({ data: { organization_id: 'org-1' }, error: null });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('PATCH /api/pilgrims/[id]', () => {
  it('returns 403 and never updates when the caller is a different organization', async () => {
    assertOrgMembershipMock.mockRejectedValue(new OrgAccessError('Forbidden', 403));

    const res = await PATCH(makePatchRequest({ first_name: 'Ahmed' }), makeParams());

    expect(res.status).toBe(403);
    expect(updatePilgrimMock).not.toHaveBeenCalled();
  });

  it('returns 404 when the pilgrim does not exist', async () => {
    pilgrimMaybeSingleMock.mockResolvedValue({ data: null, error: null });

    const res = await PATCH(makePatchRequest({ first_name: 'Ahmed' }), makeParams());

    expect(res.status).toBe(404);
    expect(assertOrgMembershipMock).not.toHaveBeenCalled();
    expect(updatePilgrimMock).not.toHaveBeenCalled();
  });

  it('updates the pilgrim for a same-org organizer', async () => {
    mockSameOrgMember();
    updatePilgrimMock.mockResolvedValue({ id: PILGRIM_ID, first_name: 'Ahmed' });

    const res = await PATCH(makePatchRequest({ first_name: 'Ahmed' }), makeParams());

    expect(res.status).toBe(200);
    expect(updatePilgrimMock).toHaveBeenCalledWith(PILGRIM_ID, { first_name: 'Ahmed' });
  });
});

describe('DELETE /api/pilgrims/[id]', () => {
  it('returns 403 and never deletes when the caller is a different organization', async () => {
    assertOrgMembershipMock.mockRejectedValue(new OrgAccessError('Forbidden', 403));

    const res = await DELETE(makeDeleteRequest(), makeParams());

    expect(res.status).toBe(403);
    expect(deletePilgrimMock).not.toHaveBeenCalled();
  });

  it('returns 404 when the pilgrim does not exist', async () => {
    pilgrimMaybeSingleMock.mockResolvedValue({ data: null, error: null });

    const res = await DELETE(makeDeleteRequest(), makeParams());

    expect(res.status).toBe(404);
    expect(deletePilgrimMock).not.toHaveBeenCalled();
  });

  it('answers 409 with the Dutch refusal when the pilgrim has a booking', async () => {
    assertOrgMembershipMock.mockResolvedValue(undefined);
    pilgrimMaybeSingleMock.mockResolvedValue({ data: { organization_id: 'org-1' } });
    const { PilgrimHasBookingError } =
      await import('@/lib/services/pilgrim/pilgrim-delete-service');
    deletePilgrimMock.mockRejectedValue(new PilgrimHasBookingError(PILGRIM_ID));

    const res = await DELETE(makeDeleteRequest(), makeParams());

    expect(res.status).toBe(HTTP_CONFLICT);
    expect(await res.json()).toEqual({
      error: 'Deze pelgrim heeft een boeking en kan niet worden verwijderd.',
    });
  });

  it('deletes the pilgrim for a same-org organizer', async () => {
    mockSameOrgMember();
    deletePilgrimMock.mockResolvedValue(undefined);

    const res = await DELETE(makeDeleteRequest(), makeParams());

    expect(res.status).toBe(200);
    expect(deletePilgrimMock).toHaveBeenCalledWith(PILGRIM_ID);
  });
});
