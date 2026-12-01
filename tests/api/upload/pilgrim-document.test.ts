import { File as NodeFile } from 'node:buffer';

import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as TripAuthGuard from '@/lib/services/trip/trip-auth-guard';

const uploadPilgrimDocumentMock = vi.fn();

vi.mock('@/lib/services/upload/upload-pilgrim-service', () => ({
  uploadPilgrimDocument: uploadPilgrimDocumentMock,
}));

// The route resolves the pilgrim's organization through getSupabaseAdmin() and
// then calls assertOrgMembership() (both added by the API auth audit, #468).
// Without these mocks the admin client throws and every request maps to a 500.
const pilgrimOrganizationId = { value: 'org-1' as string | null };
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: pilgrimOrganizationId.value
              ? { organization_id: pilgrimOrganizationId.value }
              : null,
            error: null,
          }),
        }),
      }),
    }),
  }),
}));

const assertOrgMembershipMock = vi.fn();
vi.mock('@/lib/services/trip/trip-auth-guard', async () => {
  const actual = await vi.importActual<typeof TripAuthGuard>('@/lib/services/trip/trip-auth-guard');
  return { ...actual, assertOrgMembership: assertOrgMembershipMock };
});

function makeRequest(formData: FormData): NextRequest {
  return new NextRequest('https://preview.test/api/upload/pilgrim-document', {
    method: 'POST',
    body: formData,
  });
}

// NextRequest.formData() runs undici's webidl brand check, which rejects
// jsdom's ambient `File` (globalThis.File in this test environment) — it
// isn't the same class undici recognizes. node:buffer's File is.
function makeFile(): File {
  return new NodeFile(['pdf-bytes'], 'doc.pdf', { type: 'application/pdf' }) as unknown as File;
}

beforeEach(() => {
  uploadPilgrimDocumentMock.mockReset();
  assertOrgMembershipMock.mockReset();
  assertOrgMembershipMock.mockResolvedValue(undefined);
  pilgrimOrganizationId.value = 'org-1';
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('TC-PROFILE-02: POST /api/upload/pilgrim-document field validation', () => {
  it('returns 400 with a Dutch message when no file is provided', async () => {
    const formData = new FormData();
    formData.append('pilgrimId', 'p1');
    formData.append('documentName', 'Paspoort');
    formData.append('documentType', 'paspoort');

    const { POST } = await import('@/app/api/upload/pilgrim-document/route');
    const res = await POST(makeRequest(formData));

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('Geen bestand geüpload');
    expect(uploadPilgrimDocumentMock).not.toHaveBeenCalled();
  });

  it('returns 400 with a Dutch message when pilgrimId is missing', async () => {
    const formData = new FormData();
    formData.append('file', makeFile());
    formData.append('documentName', 'Paspoort');
    formData.append('documentType', 'paspoort');

    const { POST } = await import('@/app/api/upload/pilgrim-document/route');
    const res = await POST(makeRequest(formData));

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('Pilgrim ID is vereist');
    expect(uploadPilgrimDocumentMock).not.toHaveBeenCalled();
  });

  it('returns 400 with a Dutch message when documentName is missing', async () => {
    const formData = new FormData();
    formData.append('file', makeFile());
    formData.append('pilgrimId', 'p1');

    const { POST } = await import('@/app/api/upload/pilgrim-document/route');
    const res = await POST(makeRequest(formData));

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('Document naam is vereist');
    expect(uploadPilgrimDocumentMock).not.toHaveBeenCalled();
  });

  it('returns 200 with the created document when all required fields are present', async () => {
    uploadPilgrimDocumentMock.mockResolvedValue({
      result: { publicUrl: 'https://storage.test/doc.pdf', fileName: 'doc.pdf' },
      document: { id: 'doc-1', document_name: 'Paspoort' },
    });

    const formData = new FormData();
    formData.append('file', makeFile());
    formData.append('pilgrimId', 'p1');
    formData.append('documentName', 'Paspoort');
    formData.append('documentType', 'paspoort');

    const { POST } = await import('@/app/api/upload/pilgrim-document/route');
    const res = await POST(makeRequest(formData));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({
      success: true,
      document: { id: 'doc-1', document_name: 'Paspoort' },
      url: 'https://storage.test/doc.pdf',
    });
    expect(uploadPilgrimDocumentMock).toHaveBeenCalledWith(
      expect.objectContaining({ pilgrimId: 'p1', documentName: 'Paspoort' }),
    );
  });

  it('returns 404 when the pilgrim has no resolvable organization', async () => {
    pilgrimOrganizationId.value = null;

    const formData = new FormData();
    formData.append('file', makeFile());
    formData.append('pilgrimId', 'unknown');
    formData.append('documentName', 'Paspoort');
    formData.append('documentType', 'paspoort');

    const { POST } = await import('@/app/api/upload/pilgrim-document/route');
    const res = await POST(makeRequest(formData));

    expect(res.status).toBe(404);
    expect(uploadPilgrimDocumentMock).not.toHaveBeenCalled();
  });

  it('propagates an org-membership rejection with its own status and message', async () => {
    const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
    assertOrgMembershipMock.mockRejectedValue(new OrgAccessError('Geen toegang', 403));

    const formData = new FormData();
    formData.append('file', makeFile());
    formData.append('pilgrimId', 'p1');
    formData.append('documentName', 'Paspoort');
    formData.append('documentType', 'paspoort');

    const { POST } = await import('@/app/api/upload/pilgrim-document/route');
    const res = await POST(makeRequest(formData));

    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'Geen toegang' });
    expect(uploadPilgrimDocumentMock).not.toHaveBeenCalled();
  });
});

describe('POST /api/upload/pilgrim-document requires a document type', () => {
  const missingTypeCases: Array<[string, string | null]> = [
    ['missing', null],
    ['empty', ''],
    ['whitespace', '   '],
  ];

  function buildForm(documentType: string | null): FormData {
    const formData = new FormData();
    formData.append('file', makeFile());
    formData.append('pilgrimId', 'p1');
    formData.append('documentName', 'Paspoort');
    if (documentType !== null) {
      formData.append('documentType', documentType);
    }
    return formData;
  }

  it.each(missingTypeCases)(
    'returns 400 and stores nothing when the type is %s',
    async (_, type) => {
      const { POST } = await import('@/app/api/upload/pilgrim-document/route');
      const res = await POST(makeRequest(buildForm(type)));

      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'Kies een documenttype' });
      expect(uploadPilgrimDocumentMock).not.toHaveBeenCalled();
    },
  );

  it('checks access before the type: a foreign org without a type still gets 403', async () => {
    const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
    assertOrgMembershipMock.mockRejectedValue(new OrgAccessError('Geen toegang', 403));

    const { POST } = await import('@/app/api/upload/pilgrim-document/route');
    const res = await POST(makeRequest(buildForm(null)));

    expect(res.status).toBe(403);
    expect(uploadPilgrimDocumentMock).not.toHaveBeenCalled();
  });

  it('checks the pilgrim exists before the type (404 for an unknown pilgrim)', async () => {
    pilgrimOrganizationId.value = null;

    const { POST } = await import('@/app/api/upload/pilgrim-document/route');
    const res = await POST(makeRequest(buildForm(null)));

    expect(res.status).toBe(404);
  });
});
