import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as TripAuthGuard from '@/lib/services/trip/trip-auth-guard';

const DOCUMENT_ID = 'document-1';
const PILGRIM_ID = 'pilgrim-1';

const assertOrgMembershipMock = vi.fn();
vi.mock('@/lib/services/trip/trip-auth-guard', async () => {
  const actual = await vi.importActual<typeof TripAuthGuard>('@/lib/services/trip/trip-auth-guard');
  return { ...actual, assertOrgMembership: assertOrgMembershipMock };
});

const documentMaybeSingleMock = vi.fn();
const pilgrimMaybeSingleMock = vi.fn();
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => {
      const maybeSingle =
        table === 'pilgrim_documents' ? documentMaybeSingleMock : pilgrimMaybeSingleMock;
      return { select: () => ({ eq: () => ({ maybeSingle }) }) };
    },
  }),
}));

const deletePilgrimDocumentMock = vi.fn();
vi.mock('@/lib/services/pilgrim/pilgrim-document-service', async (importActual) => {
  const actual = await importActual<Record<string, unknown>>();
  return {
    ...actual,
    deletePilgrimDocument: (...args: unknown[]) => deletePilgrimDocumentMock(...args),
  };
});

const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
const { DELETE } = await import('@/app/api/pilgrims/documents/[documentId]/route');

function makeParams(): { params: Promise<{ documentId: string }> } {
  return { params: Promise.resolve({ documentId: DOCUMENT_ID }) };
}

function makeDeleteRequest(): NextRequest {
  return new NextRequest(`https://preview.test/api/pilgrims/documents/${DOCUMENT_ID}`, {
    method: 'DELETE',
  });
}

beforeEach(() => {
  assertOrgMembershipMock.mockReset();
  documentMaybeSingleMock.mockReset();
  pilgrimMaybeSingleMock.mockReset();
  deletePilgrimDocumentMock.mockReset();
  documentMaybeSingleMock.mockResolvedValue({ data: { pilgrim_id: PILGRIM_ID }, error: null });
  pilgrimMaybeSingleMock.mockResolvedValue({ data: { organization_id: 'org-1' }, error: null });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('DELETE /api/pilgrims/documents/[documentId]', () => {
  it('returns 403 and never deletes when the caller is a different organization', async () => {
    assertOrgMembershipMock.mockRejectedValue(new OrgAccessError('Forbidden', 403));

    const res = await DELETE(makeDeleteRequest(), makeParams());

    expect(res.status).toBe(403);
    expect(deletePilgrimDocumentMock).not.toHaveBeenCalled();
  });

  it('returns 404 when the document does not exist', async () => {
    documentMaybeSingleMock.mockResolvedValue({ data: null, error: null });

    const res = await DELETE(makeDeleteRequest(), makeParams());

    expect(res.status).toBe(404);
    expect(assertOrgMembershipMock).not.toHaveBeenCalled();
    expect(deletePilgrimDocumentMock).not.toHaveBeenCalled();
  });

  it('returns 404 when the owning pilgrim no longer exists', async () => {
    pilgrimMaybeSingleMock.mockResolvedValue({ data: null, error: null });

    const res = await DELETE(makeDeleteRequest(), makeParams());

    expect(res.status).toBe(404);
    expect(deletePilgrimDocumentMock).not.toHaveBeenCalled();
  });

  it('deletes the document for a same-org organizer', async () => {
    assertOrgMembershipMock.mockResolvedValue({
      authUserId: 'auth-1',
      dbUserId: 'db-1',
      role: ['organizer'],
      organizationId: 'org-1',
    });
    deletePilgrimDocumentMock.mockResolvedValue(undefined);

    const res = await DELETE(makeDeleteRequest(), makeParams());

    expect(res.status).toBe(200);
    expect(deletePilgrimDocumentMock).toHaveBeenCalledWith(DOCUMENT_ID);
  });
});
