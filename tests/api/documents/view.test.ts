import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Card #607: POST /api/documents/view forwards to document-view on the
// platform channel. The session comes from the cookies (mocked server client),
// the server key from the server env, and nothing the client sends can add
// headers or skip the server-side window decision.

const SUPABASE_URL = 'https://project.supabase.co';
const ANON_KEY = 'anon-key';
const SERVICE_ROLE_KEY = 'sb_secret_server-only';
const ACCESS_TOKEN = 'cookie-session-access-token';

const getUserMock = vi.fn();
const getSessionMock = vi.fn();
vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: () => getUserMock(), getSession: () => getSessionMock() },
  }),
}));

const { POST } = await import('@/app/api/documents/view/route');

function viewRequest(body: unknown, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest('https://platform.test/api/documents/view', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

function mockUpstream(response: Response) {
  const fetchMock = vi.fn(async () => response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function upstreamError(status: number, code: string): Response {
  return new Response(JSON.stringify({ error: { message: code, code } }), { status });
}

function forwardedCall(fetchMock: ReturnType<typeof mockUpstream>) {
  const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
  return {
    url,
    headers: init.headers as Record<string, string>,
    body: JSON.parse(init.body as string),
  };
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', SUPABASE_URL);
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', ANON_KEY);
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', SERVICE_ROLE_KEY);
  getUserMock.mockResolvedValue({ data: { user: { id: 'user-1' } } });
  getSessionMock.mockResolvedValue({ data: { session: { access_token: ACCESS_TOKEN } } });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('POST /api/documents/view', () => {
  it('forwards on the platform channel with the cookie session and the server key', async () => {
    const fetchMock = mockUpstream(new Response('bytes', { status: 200 }));

    await POST(viewRequest({ source: 'pilgrim_documents', documentId: 'doc-1' }));

    const call = forwardedCall(fetchMock);
    expect(call.url).toBe(
      `${SUPABASE_URL}/functions/v1/document-view?forceFunctionRegion=eu-central-1`,
    );
    expect(call.headers).toMatchObject({
      Authorization: `Bearer ${ACCESS_TOKEN}`,
      apikey: ANON_KEY,
      'x-rihlaah-server-key': SERVICE_ROLE_KEY,
    });
    expect(call.body).toEqual({ source: 'pilgrim_documents', document_id: 'doc-1' });
  });

  it('forwards a typed password once', async () => {
    const fetchMock = mockUpstream(new Response('bytes', { status: 200 }));

    await POST(viewRequest({ source: 'guide_documents', documentId: 'doc-2', password: 'pw' }));

    expect(forwardedCall(fetchMock).body).toEqual({
      source: 'guide_documents',
      document_id: 'doc-2',
      password: 'pw',
    });
  });

  it('never forwards client headers or body fields that could claim a window', async () => {
    const fetchMock = mockUpstream(new Response('bytes', { status: 200 }));

    await POST(
      viewRequest(
        { source: 'pilgrim_documents', documentId: 'doc-1', windowValid: true, channel: 'x' },
        { 'x-rihlaah-server-key': 'forged', Authorization: 'Bearer forged-token' },
      ),
    );

    const call = forwardedCall(fetchMock);
    expect(call.headers['x-rihlaah-server-key']).toBe(SERVICE_ROLE_KEY);
    expect(call.headers.Authorization).toBe(`Bearer ${ACCESS_TOKEN}`);
    expect(call.body).toEqual({ source: 'pilgrim_documents', document_id: 'doc-1' });
  });

  it('streams the document back with its filename and no-store', async () => {
    mockUpstream(
      new Response('bytes', {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': 'inline; filename="paspoort.pdf"',
        },
      }),
    );

    const response = await POST(viewRequest({ source: 'pilgrim_documents', documentId: 'doc-1' }));

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Disposition')).toBe('inline; filename="paspoort.pdf"');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.text()).toBe('bytes');
  });

  it('relays reauth_required and invalid_password as 401', async () => {
    for (const code of ['reauth_required', 'invalid_password']) {
      mockUpstream(upstreamError(401, code));
      const response = await POST(viewRequest({ source: 'pilgrim_documents', documentId: 'd' }));
      expect(response.status).toBe(401);
      expect((await response.json()).error.code).toBe(code);
    }
  });

  it('hides upstream 5xx details behind a generic error', async () => {
    mockUpstream(upstreamError(500, 'encryption key missing'));

    const response = await POST(viewRequest({ source: 'pilgrim_documents', documentId: 'd' }));

    expect(response.status).toBe(500);
    expect((await response.json()).error.code).toBe('internal_error');
  });

  it('refuses without a cookie session and never calls the edge function', async () => {
    getUserMock.mockResolvedValue({ data: { user: null } });
    const fetchMock = mockUpstream(new Response('bytes', { status: 200 }));

    const response = await POST(viewRequest({ source: 'pilgrim_documents', documentId: 'd' }));

    expect(response.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects an unknown source or a missing document id', async () => {
    const fetchMock = mockUpstream(new Response('bytes', { status: 200 }));

    for (const body of [{ source: 'users', documentId: 'd' }, { source: 'pilgrim_documents' }]) {
      expect((await POST(viewRequest(body))).status).toBe(400);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });
  describe('Hajj registration documents (card #683)', () => {
    it('forwards the document kind of a registration on the platform channel', async () => {
      const fetchMock = mockUpstream(new Response('bytes', { status: 200 }));

      await POST(
        viewRequest({
          source: 'hajj_registrations',
          documentId: 'registration-1',
          documentKind: 'passport',
          password: 'pw',
        }),
      );

      expect(forwardedCall(fetchMock).body).toEqual({
        source: 'hajj_registrations',
        document_id: 'registration-1',
        document_kind: 'passport',
        password: 'pw',
      });
    });

    it('opens a pasfoto without a password', async () => {
      const fetchMock = mockUpstream(new Response('bytes', { status: 200 }));

      const response = await POST(
        viewRequest({
          source: 'hajj_registrations',
          documentId: 'registration-1',
          documentKind: 'photo',
        }),
      );

      expect(response.status).toBe(200);
      expect(forwardedCall(fetchMock).body).toEqual({
        source: 'hajj_registrations',
        document_id: 'registration-1',
        document_kind: 'photo',
      });
    });

    it('rejects a registration without a kind, or an unknown kind', async () => {
      const fetchMock = mockUpstream(new Response('bytes', { status: 200 }));

      for (const documentKind of [undefined, 'visa']) {
        const response = await POST(
          viewRequest({ source: 'hajj_registrations', documentId: 'r', documentKind }),
        );
        expect(response.status).toBe(400);
      }
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it.each([
      ['passport', '22222222-2222-4222-8222-222222222222'],
      ['nusuk_confirmation', undefined],
    ])(
      'forwards the %s of a traveller or of the registration (card #770)',
      async (kind, personId) => {
        const fetchMock = mockUpstream(new Response('bytes', { status: 200 }));

        await POST(
          viewRequest({
            source: 'hajj_registrations',
            documentId: 'registration-1',
            documentKind: kind,
            personId,
          }),
        );

        expect(forwardedCall(fetchMock).body).toEqual({
          source: 'hajj_registrations',
          document_id: 'registration-1',
          document_kind: kind,
          ...(personId ? { person_id: personId } : {}),
        });
      },
    );

    it('rejects a person that is no uuid, or a person on another source', async () => {
      const fetchMock = mockUpstream(new Response('bytes', { status: 200 }));
      const personId = '22222222-2222-4222-8222-222222222222';

      for (const body of [
        { source: 'hajj_registrations', documentId: 'r', documentKind: 'photo', personId: '1' },
        { source: 'pilgrim_documents', documentId: 'd', personId },
      ]) {
        expect((await POST(viewRequest(body))).status).toBe(400);
      }
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it.each(['passport', 'photo'])('forwards the %s of a potential (card #860)', async (kind) => {
      const fetchMock = mockUpstream(new Response('bytes', { status: 200 }));

      await POST(
        viewRequest({ source: 'hajj_potentials', documentId: 'potential-1', documentKind: kind }),
      );

      expect(forwardedCall(fetchMock).body).toEqual({
        source: 'hajj_potentials',
        document_id: 'potential-1',
        document_kind: kind,
      });
    });

    it('rejects a potential without a kind, with another one or with a person', async () => {
      const fetchMock = mockUpstream(new Response('bytes', { status: 200 }));
      const personId = '22222222-2222-4222-8222-222222222222';

      for (const extra of [
        {},
        { documentKind: 'nusuk_confirmation' },
        { documentKind: 'photo', personId },
      ]) {
        const body = { source: 'hajj_potentials', documentId: 'p', ...extra };
        expect((await POST(viewRequest(body))).status).toBe(400);
      }
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('rejects a document kind on the existing sources', async () => {
      const fetchMock = mockUpstream(new Response('bytes', { status: 200 }));

      const response = await POST(
        viewRequest({ source: 'pilgrim_documents', documentId: 'd', documentKind: 'photo' }),
      );

      expect(response.status).toBe(400);
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });
});
