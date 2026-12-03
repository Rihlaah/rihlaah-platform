import { File as NodeFile } from 'node:buffer';

import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as TripAuthGuard from '@/lib/services/trip/trip-auth-guard';

const uploadGuideDocumentMock = vi.fn();

vi.mock('@/lib/services/upload/upload-guide-service', () => ({
  uploadGuideDocument: uploadGuideDocumentMock,
}));

const guideOrganizationId = { value: 'org-1' as string | null };
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: guideOrganizationId.value ? { organization_id: guideOrganizationId.value } : null,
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
  return new NextRequest('https://preview.test/api/upload/guide-document', {
    method: 'POST',
    body: formData,
  });
}

// undici's formData() brand check rejects jsdom's File; node:buffer's File passes.
function buildForm(documentType: string | null): FormData {
  const formData = new FormData();
  formData.append(
    'file',
    new NodeFile(['pdf-bytes'], 'doc.pdf', { type: 'application/pdf' }) as unknown as File,
  );
  formData.append('guideId', 'g1');
  formData.append('documentName', 'Paspoort');
  if (documentType !== null) {
    formData.append('documentType', documentType);
  }
  return formData;
}

beforeEach(() => {
  uploadGuideDocumentMock.mockReset();
  assertOrgMembershipMock.mockReset();
  assertOrgMembershipMock.mockResolvedValue(undefined);
  guideOrganizationId.value = 'org-1';
});

describe('POST /api/upload/guide-document document type', () => {
  it.each([
    ['missing', null],
    ['empty', ''],
    ['whitespace', '   '],
  ])('returns 400 and stores nothing when the type is %s', async (_, type) => {
    const { POST } = await import('@/app/api/upload/guide-document/route');
    const res = await POST(makeRequest(buildForm(type)));

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Kies een documenttype' });
    expect(uploadGuideDocumentMock).not.toHaveBeenCalled();
  });

  it('checks access before the type: a foreign org without a type still gets 403', async () => {
    const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
    assertOrgMembershipMock.mockRejectedValue(new OrgAccessError('Geen toegang', 403));

    const { POST } = await import('@/app/api/upload/guide-document/route');
    const res = await POST(makeRequest(buildForm(null)));

    expect(res.status).toBe(403);
    expect(uploadGuideDocumentMock).not.toHaveBeenCalled();
  });

  it('returns 404 for an unknown guide before looking at the type', async () => {
    guideOrganizationId.value = null;

    const { POST } = await import('@/app/api/upload/guide-document/route');
    const res = await POST(makeRequest(buildForm(null)));

    expect(res.status).toBe(404);
  });

  it('uploads and returns 200 when a type is given', async () => {
    uploadGuideDocumentMock.mockResolvedValue({
      result: { publicUrl: 'https://storage.test/doc.pdf', fileName: 'doc.pdf' },
      document: { id: 'doc-1' },
    });

    const { POST } = await import('@/app/api/upload/guide-document/route');
    const res = await POST(makeRequest(buildForm('paspoort')));

    expect(res.status).toBe(200);
    expect(uploadGuideDocumentMock).toHaveBeenCalledWith(
      expect.objectContaining({ guideId: 'g1', documentType: 'paspoort' }),
    );
  });
});
