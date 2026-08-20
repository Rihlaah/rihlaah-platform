// @vitest-environment node
// NextRequest's multipart formData() parser (undici) rejects jsdom's File/
// FormData polyfills at a webidl brand check, so this suite runs under the
// Node environment where those globals are undici's own classes.
import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as TripAuthGuard from '@/lib/services/trip/trip-auth-guard';

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test-project.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';

const assertOrgMembershipMock = vi.fn();
vi.mock('@/lib/services/trip/trip-auth-guard', async () => {
  const actual = await vi.importActual<typeof TripAuthGuard>('@/lib/services/trip/trip-auth-guard');
  return {
    ...actual,
    assertOrgMembership: assertOrgMembershipMock,
  };
});

const maybeSingleMock = vi.fn();
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: maybeSingleMock }) }) }),
  }),
}));

const overwritePilgrimDocumentMock = vi.fn();
vi.mock('@/lib/services/upload/upload-pilgrim-service', () => ({
  overwritePilgrimDocument: (...args: unknown[]) => overwritePilgrimDocumentMock(...args),
}));

const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
const { POST } = await import('@/app/api/upload/pilgrim-document-overwrite/route');

function buildRequest(documentId: string): NextRequest {
  const formData = new FormData();
  formData.append('documentId', documentId);
  formData.append('file', new File(['content'], 'passport.pdf', { type: 'application/pdf' }));
  return new NextRequest('https://preview.test/api/upload/pilgrim-document-overwrite', {
    method: 'POST',
    body: formData,
  });
}

beforeEach(() => {
  assertOrgMembershipMock.mockReset();
  maybeSingleMock.mockReset();
  overwritePilgrimDocumentMock.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('POST /api/upload/pilgrim-document-overwrite', () => {
  it('rejects a cross-tenant overwrite (403) and never touches storage', async () => {
    maybeSingleMock
      .mockResolvedValueOnce({ data: { pilgrim_id: 'pilgrim-victim' }, error: null })
      .mockResolvedValueOnce({ data: { organization_id: 'org-victim' }, error: null });
    assertOrgMembershipMock.mockRejectedValue(new OrgAccessError('Forbidden', 403));

    const response = await POST(buildRequest('doc-1'));

    expect(response.status).toBe(403);
    expect(assertOrgMembershipMock).toHaveBeenCalledWith('org-victim');
    expect(overwritePilgrimDocumentMock).not.toHaveBeenCalled();
  });

  it('returns 404 when the document does not exist', async () => {
    maybeSingleMock.mockResolvedValueOnce({ data: null, error: null });

    const response = await POST(buildRequest('doc-missing'));

    expect(response.status).toBe(404);
    expect(assertOrgMembershipMock).not.toHaveBeenCalled();
    expect(overwritePilgrimDocumentMock).not.toHaveBeenCalled();
  });

  it('overwrites the document for a same-tenant organizer (happy path)', async () => {
    maybeSingleMock
      .mockResolvedValueOnce({ data: { pilgrim_id: 'pilgrim-1' }, error: null })
      .mockResolvedValueOnce({ data: { organization_id: 'org-1' }, error: null });
    assertOrgMembershipMock.mockResolvedValue({
      authUserId: 'auth-1',
      dbUserId: 'db-1',
      role: ['organizer'],
      organizationId: 'org-1',
    });
    overwritePilgrimDocumentMock.mockResolvedValue({
      result: { publicUrl: 'https://cdn.test/doc.pdf', fileName: 'doc.pdf', filePath: 'doc.pdf' },
      document: { id: 'doc-1' },
    });

    const response = await POST(buildRequest('doc-1'));
    const body = (await response.json()) as { success?: boolean };

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    expect(overwritePilgrimDocumentMock).toHaveBeenCalledWith(
      expect.objectContaining({ documentId: 'doc-1' }),
    );
  });
});
