import { File as NodeFile } from 'node:buffer';

import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const uploadPilgrimDocumentMock = vi.fn();

vi.mock('@/lib/services/upload/upload-pilgrim-service', () => ({
  uploadPilgrimDocument: uploadPilgrimDocumentMock,
}));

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
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('TC-PROFILE-02: POST /api/upload/pilgrim-document field validation', () => {
  it('returns 400 with a Dutch message when no file is provided', async () => {
    const formData = new FormData();
    formData.append('pilgrimId', 'p1');
    formData.append('documentName', 'Paspoort');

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
});
