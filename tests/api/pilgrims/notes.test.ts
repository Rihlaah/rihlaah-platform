import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as TripAuthGuard from '@/lib/services/trip/trip-auth-guard';

const NOTE_ID = 'note-1';
const PILGRIM_ID = 'pilgrim-1';

const assertOrgMembershipMock = vi.fn();
vi.mock('@/lib/services/trip/trip-auth-guard', async () => {
  const actual = await vi.importActual<typeof TripAuthGuard>('@/lib/services/trip/trip-auth-guard');
  return { ...actual, assertOrgMembership: assertOrgMembershipMock };
});

const noteMaybeSingleMock = vi.fn();
const pilgrimMaybeSingleMock = vi.fn();
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => {
      const maybeSingle = table === 'pilgrim_notes' ? noteMaybeSingleMock : pilgrimMaybeSingleMock;
      return { select: () => ({ eq: () => ({ maybeSingle }) }) };
    },
  }),
}));

const updatePilgrimNoteMock = vi.fn();
const deletePilgrimNoteMock = vi.fn();
vi.mock('@/lib/services/pilgrim/pilgrim-note-service', async (importActual) => {
  const actual = await importActual<Record<string, unknown>>();
  return {
    ...actual,
    updatePilgrimNote: (...args: unknown[]) => updatePilgrimNoteMock(...args),
    deletePilgrimNote: (...args: unknown[]) => deletePilgrimNoteMock(...args),
  };
});

const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
const { PATCH, DELETE } = await import('@/app/api/pilgrims/notes/[noteId]/route');

function makeParams(): { params: Promise<{ noteId: string }> } {
  return { params: Promise.resolve({ noteId: NOTE_ID }) };
}

function makePatchRequest(body: unknown): NextRequest {
  return new NextRequest(`https://preview.test/api/pilgrims/notes/${NOTE_ID}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function makeDeleteRequest(): NextRequest {
  return new NextRequest(`https://preview.test/api/pilgrims/notes/${NOTE_ID}`, {
    method: 'DELETE',
  });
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
  noteMaybeSingleMock.mockReset();
  pilgrimMaybeSingleMock.mockReset();
  updatePilgrimNoteMock.mockReset();
  deletePilgrimNoteMock.mockReset();
  noteMaybeSingleMock.mockResolvedValue({ data: { pilgrim_id: PILGRIM_ID }, error: null });
  pilgrimMaybeSingleMock.mockResolvedValue({ data: { organization_id: 'org-1' }, error: null });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('PATCH /api/pilgrims/notes/[noteId]', () => {
  it('returns 403 and never updates when the caller is a different organization', async () => {
    assertOrgMembershipMock.mockRejectedValue(new OrgAccessError('Forbidden', 403));

    const res = await PATCH(makePatchRequest({ note_text: 'hi' }), makeParams());

    expect(res.status).toBe(403);
    expect(updatePilgrimNoteMock).not.toHaveBeenCalled();
  });

  it('returns 404 when the note does not exist', async () => {
    noteMaybeSingleMock.mockResolvedValue({ data: null, error: null });

    const res = await PATCH(makePatchRequest({ note_text: 'hi' }), makeParams());

    expect(res.status).toBe(404);
    expect(assertOrgMembershipMock).not.toHaveBeenCalled();
    expect(updatePilgrimNoteMock).not.toHaveBeenCalled();
  });

  it('updates the note for a same-org organizer', async () => {
    mockSameOrgMember();
    updatePilgrimNoteMock.mockResolvedValue({ id: NOTE_ID, note_text: 'hi' });

    const res = await PATCH(makePatchRequest({ note_text: 'hi' }), makeParams());

    expect(res.status).toBe(200);
    expect(updatePilgrimNoteMock).toHaveBeenCalledWith(NOTE_ID, { note_text: 'hi' });
  });
});

describe('DELETE /api/pilgrims/notes/[noteId]', () => {
  it('returns 403 and never deletes when the caller is a different organization', async () => {
    assertOrgMembershipMock.mockRejectedValue(new OrgAccessError('Forbidden', 403));

    const res = await DELETE(makeDeleteRequest(), makeParams());

    expect(res.status).toBe(403);
    expect(deletePilgrimNoteMock).not.toHaveBeenCalled();
  });

  it('returns 404 when the note does not exist', async () => {
    noteMaybeSingleMock.mockResolvedValue({ data: null, error: null });

    const res = await DELETE(makeDeleteRequest(), makeParams());

    expect(res.status).toBe(404);
    expect(deletePilgrimNoteMock).not.toHaveBeenCalled();
  });

  it('deletes the note for a same-org organizer', async () => {
    mockSameOrgMember();
    deletePilgrimNoteMock.mockResolvedValue(undefined);

    const res = await DELETE(makeDeleteRequest(), makeParams());

    expect(res.status).toBe(200);
    expect(deletePilgrimNoteMock).toHaveBeenCalledWith(NOTE_ID);
  });
});
