import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// viewDocument() posts to the platform's own /api/documents/view route, which
// reads the session from the cookies server-side (card #607); it never sends a
// token itself. uploadDocument() still calls the edge function directly.

const SUPABASE_URL = 'https://project.supabase.co';
const ANON_KEY = 'anon-key';
const SERVICE_ROLE_KEY = 'service-role-key';

const HTTP_OK = 200;
const HTTP_UNAUTHORIZED = 401;
const HTTP_NOT_FOUND = 404;

async function importRepository() {
  return import('@/lib/repositories/secure-document-repository');
}

interface FakeResponseInit {
  ok: boolean;
  status: number;
  disposition?: string;
  blob?: Blob;
  json?: unknown;
}

function buildFakeResponse(init: FakeResponseInit): Response {
  return {
    ok: init.ok,
    status: init.status,
    headers: {
      get: (name: string) =>
        name.toLowerCase() === 'content-disposition' ? (init.disposition ?? null) : null,
    },
    blob: async () => init.blob ?? new Blob([]),
    json: async () => init.json ?? {},
  } as unknown as Response;
}

function buildErrorResponse(status: number, code: string, message: string): Response {
  return buildFakeResponse({ ok: false, status, json: { error: { code, message } } });
}

function mockFetch(response: Response) {
  const fetchMock = vi.fn(async () => response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function lastRequestInit(fetchMock: ReturnType<typeof mockFetch>): RequestInit {
  return (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
}

function lastRequestUrl(fetchMock: ReturnType<typeof mockFetch>): string {
  return (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[0];
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', SUPABASE_URL);
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', ANON_KEY);
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', SERVICE_ROLE_KEY);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('viewDocument', () => {
  it('returns the decrypted blob and the filename from Content-Disposition', async () => {
    const { viewDocument } = await importRepository();
    const blob = new Blob(['decrypted-bytes'], { type: 'application/pdf' });
    mockFetch(
      buildFakeResponse({
        ok: true,
        status: HTTP_OK,
        blob,
        disposition: 'inline; filename="paspoort.pdf"',
      }),
    );

    const result = await viewDocument({
      source: 'pilgrim_documents',
      documentId: 'doc-1',
      password: 'hunter2',
    });

    expect(result.blob).toBe(blob);
    expect(result.filename).toBe('paspoort.pdf');
  });

  it('posts the document reference and password to the platform route', async () => {
    const { viewDocument } = await importRepository();
    const fetchMock = mockFetch(buildFakeResponse({ ok: true, status: HTTP_OK }));

    await viewDocument({
      source: 'guide_documents',
      documentId: 'doc-2',
      password: 'hunter2',
    });

    expect(lastRequestUrl(fetchMock)).toBe('/api/documents/view');
    const requestInit = lastRequestInit(fetchMock);
    expect(requestInit.credentials).toBe('same-origin');
    expect(requestInit.headers).not.toHaveProperty('Authorization');
    expect(JSON.parse(requestInit.body as string)).toEqual({
      source: 'guide_documents',
      documentId: 'doc-2',
      password: 'hunter2',
    });
  });

  it('omits the password when none is given, to use the server-side window', async () => {
    const { viewDocument } = await importRepository();
    const fetchMock = mockFetch(buildFakeResponse({ ok: true, status: HTTP_OK }));

    await viewDocument({ source: 'pilgrim_documents', documentId: 'doc-1' });

    expect(JSON.parse(lastRequestInit(fetchMock).body as string)).toEqual({
      source: 'pilgrim_documents',
      documentId: 'doc-1',
    });
  });

  it('sends the document kind of a Hajj registration document', async () => {
    const { viewDocument } = await importRepository();
    const fetchMock = mockFetch(buildFakeResponse({ ok: true, status: HTTP_OK }));

    await viewDocument({
      source: 'hajj_registrations',
      documentId: 'registration-1',
      documentKind: 'photo',
    });

    expect(JSON.parse(lastRequestInit(fetchMock).body as string)).toEqual({
      source: 'hajj_registrations',
      documentId: 'registration-1',
      documentKind: 'photo',
    });
  });

  it('sends the traveller of a Hajj registration document', async () => {
    const { viewDocument } = await importRepository();
    const fetchMock = mockFetch(buildFakeResponse({ ok: true, status: HTTP_OK }));

    await viewDocument({
      source: 'hajj_registrations',
      documentId: 'registration-1',
      documentKind: 'passport',
      personId: 'person-2',
    });

    expect(JSON.parse(lastRequestInit(fetchMock).body as string)).toEqual({
      source: 'hajj_registrations',
      documentId: 'registration-1',
      documentKind: 'passport',
      personId: 'person-2',
    });
  });

  it('throws a reauth_required error when the window does not cover the document', async () => {
    const { viewDocument } = await importRepository();
    mockFetch(buildErrorResponse(HTTP_UNAUTHORIZED, 'reauth_required', 'Password required'));

    await expect(
      viewDocument({ source: 'pilgrim_documents', documentId: 'doc-1' }),
    ).rejects.toMatchObject({ code: 'reauth_required', status: HTTP_UNAUTHORIZED });
  });

  it('throws an invalid_password error when the password is rejected', async () => {
    const { viewDocument, SecureDocumentError } = await importRepository();
    mockFetch(buildErrorResponse(HTTP_UNAUTHORIZED, 'invalid_password', 'Invalid password'));

    const call = viewDocument({
      source: 'pilgrim_documents',
      documentId: 'doc-1',
      password: 'wrong',
    });

    await expect(call).rejects.toBeInstanceOf(SecureDocumentError);
    await expect(call).rejects.toMatchObject({
      code: 'invalid_password',
      status: HTTP_UNAUTHORIZED,
    });
  });

  it('throws a not_found error when the document is not visible to the caller', async () => {
    const { viewDocument, SecureDocumentError } = await importRepository();
    mockFetch(buildErrorResponse(HTTP_NOT_FOUND, 'not_found', 'Document not found'));

    const call = viewDocument({
      source: 'pilgrim_documents',
      documentId: 'missing',
      password: 'hunter2',
    });

    await expect(call).rejects.toBeInstanceOf(SecureDocumentError);
    await expect(call).rejects.toMatchObject({ code: 'not_found', status: HTTP_NOT_FOUND });
  });

  it('falls back to a generic filename when Content-Disposition is absent', async () => {
    const { viewDocument } = await importRepository();
    mockFetch(buildFakeResponse({ ok: true, status: HTTP_OK }));

    const result = await viewDocument({
      source: 'pilgrim_documents',
      documentId: 'doc-1',
      password: 'hunter2',
    });

    expect(result.filename).toBe('document');
  });
});

describe('uploadDocument', () => {
  const file = () => new File(['bytes'], 'paspoort.pdf', { type: 'application/pdf' });

  it('returns the stored path and public URL', async () => {
    const { uploadDocument } = await importRepository();
    mockFetch(
      buildFakeResponse({
        ok: true,
        status: HTTP_OK,
        json: { path: 'pilgrim-documents/abc.pdf', publicUrl: `${SUPABASE_URL}/storage/abc.pdf` },
      }),
    );

    const result = await uploadDocument({
      bucket: 'pilgrim-documents',
      path: 'pilgrim-documents/abc.pdf',
      file: file(),
    });

    expect(result).toEqual({
      path: 'pilgrim-documents/abc.pdf',
      publicUrl: `${SUPABASE_URL}/storage/abc.pdf`,
    });
  });

  it('authenticates server-side calls with the service-role key', async () => {
    const { uploadDocument } = await importRepository();
    const fetchMock = mockFetch(buildFakeResponse({ ok: true, status: HTTP_OK, json: {} }));

    await uploadDocument({
      bucket: 'guide-documents',
      path: 'guide-documents/abc.pdf',
      file: file(),
    });

    expect(lastRequestUrl(fetchMock)).toBe(
      `${SUPABASE_URL}/functions/v1/document-upload?forceFunctionRegion=eu-central-1`,
    );
    expect(lastRequestInit(fetchMock).headers).toMatchObject({
      Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
    });
  });

  it('authenticates server-side calls with a modern secret key via apikey, not Authorization', async () => {
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'sb_secret_abc123');
    const { uploadDocument } = await importRepository();
    const fetchMock = mockFetch(buildFakeResponse({ ok: true, status: HTTP_OK, json: {} }));

    await uploadDocument({
      bucket: 'guide-documents',
      path: 'guide-documents/abc.pdf',
      file: file(),
    });

    const headers = lastRequestInit(fetchMock).headers as Record<string, string>;
    expect(headers).toMatchObject({ apikey: 'sb_secret_abc123' });
    expect(headers.Authorization).toBeUndefined();
  });

  it('authenticates browser calls with the supplied session token', async () => {
    const { uploadDocument } = await importRepository();
    const fetchMock = mockFetch(buildFakeResponse({ ok: true, status: HTTP_OK, json: {} }));

    await uploadDocument({
      bucket: 'pilgrim-documents',
      path: 'drafts/abc.pdf',
      file: file(),
      accessToken: 'browser-token',
    });

    expect(lastRequestInit(fetchMock).headers).toMatchObject({
      Authorization: 'Bearer browser-token',
    });
  });

  it('sends the bucket, path and file as multipart form data', async () => {
    const { uploadDocument } = await importRepository();
    const fetchMock = mockFetch(buildFakeResponse({ ok: true, status: HTTP_OK, json: {} }));

    await uploadDocument({
      bucket: 'pilgrim-documents',
      path: 'drafts/abc.pdf',
      file: file(),
    });

    const body = lastRequestInit(fetchMock).body as FormData;
    expect(body.get('bucket')).toBe('pilgrim-documents');
    expect(body.get('path')).toBe('drafts/abc.pdf');
    expect((body.get('file') as File).name).toBe('paspoort.pdf');
  });

  it('surfaces the edge function error contract on failure', async () => {
    const { uploadDocument, SecureDocumentError } = await importRepository();
    mockFetch(buildErrorResponse(HTTP_UNAUTHORIZED, 'validation', 'Unsupported file type'));

    const call = uploadDocument({
      bucket: 'pilgrim-documents',
      path: 'drafts/abc.exe',
      file: file(),
    });

    await expect(call).rejects.toBeInstanceOf(SecureDocumentError);
    await expect(call).rejects.toMatchObject({ code: 'validation' });
  });
});
