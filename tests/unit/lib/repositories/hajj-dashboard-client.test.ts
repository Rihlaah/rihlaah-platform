// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  downloadHajjFile,
  fetchHajjDashboard,
  sendHajjRequest,
  uploadHajjRegistrationDocument,
} from '@/lib/repositories/hajj-dashboard-client';
import { HajjDashboardHttpError } from '@/lib/repositories/hajj-dashboard-http-error';

// Card #683: the browser reads the dashboard through the organiser API with the session token and
// the current organisation, and tells "not found" apart from a failure.

const getSession = vi.hoisted(() => vi.fn());
const HTTP_NOT_FOUND = 404;
const HTTP_SERVER_ERROR = 500;
const HTTP_UNPROCESSABLE = 422;
const HTTP_CREATED = 201;
const HTTP_CONFLICT = 409;
const organizationId = vi.hoisted(() => ({ value: 'org-1' as string | null }));

vi.mock('@/lib/supabase/client', () => ({ supabase: { auth: { getSession } } }));
vi.mock('@/lib/storage/organization-storage', () => ({
  getCurrentOrganizationId: () => organizationId.value,
}));

beforeEach(() => {
  getSession.mockResolvedValue({ data: { session: { access_token: 'token' } } });
  organizationId.value = 'org-1';
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubFetch(response: Response) {
  const fetchMock = vi.fn(async () => response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('fetchHajjDashboard', () => {
  it('sends the session token and the current organisation, and returns the JSON', async () => {
    const fetchMock = stubFetch(Response.json({ enabled: true }));

    await expect(fetchHajjDashboard('/api/organizer/hajj/module')).resolves.toEqual({
      enabled: true,
    });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/organizer/hajj/module');
    expect(init.headers).toEqual({ Authorization: 'Bearer token', 'X-Organization-Id': 'org-1' });
    expect(init.cache).toBe('no-store');
  });

  it('leaves the organisation header out when none is selected', async () => {
    organizationId.value = null;
    const fetchMock = stubFetch(Response.json({}));

    await fetchHajjDashboard('/x');

    const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(init.headers).toEqual({ Authorization: 'Bearer token' });
  });

  it('throws an error carrying the status', async () => {
    stubFetch(Response.json({ error: 'Niet gevonden' }, { status: HTTP_NOT_FOUND }));

    await expect(fetchHajjDashboard('/x')).rejects.toMatchObject({
      name: 'HajjDashboardHttpError',
      status: HTTP_NOT_FOUND,
    });
    expect(new HajjDashboardHttpError(HTTP_SERVER_ERROR)).toBeInstanceOf(Error);
  });

  it('throws without a session and never calls the API', async () => {
    getSession.mockResolvedValue({ data: { session: null } });
    const fetchMock = stubFetch(Response.json({}));

    await expect(fetchHajjDashboard('/x')).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('downloadHajjFile', () => {
  const CSV_HEADERS = {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="hadj-aanmeldingen-mei-2027-2026-12-10.csv"',
  };

  it('sends the session token and organisation and returns the file with its name', async () => {
    const fetchMock = stubFetch(new Response('"a"', { headers: CSV_HEADERS }));

    const file = await downloadHajjFile('/api/organizer/hajj/registrations/export?season=x');

    expect(file.filename).toBe('hadj-aanmeldingen-mei-2027-2026-12-10.csv');
    expect(await file.blob.text()).toBe('"a"');
    const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(init.headers).toEqual({ Authorization: 'Bearer token', 'X-Organization-Id': 'org-1' });
  });

  it('falls back to a plain name when the response names no file', async () => {
    stubFetch(new Response('"a"'));

    expect((await downloadHajjFile('/x')).filename).toBe('hadj-aanmeldingen.csv');
  });

  it('throws the message of the server for a refused export', async () => {
    stubFetch(Response.json({ error: 'Te veel aanmeldingen' }, { status: HTTP_UNPROCESSABLE }));

    await expect(downloadHajjFile('/x')).rejects.toThrow('Te veel aanmeldingen');
  });

  it('throws an error carrying the status for any other failure', async () => {
    stubFetch(Response.json({ error: 'Niet gevonden' }, { status: HTTP_NOT_FOUND }));

    await expect(downloadHajjFile('/x')).rejects.toMatchObject({
      name: 'HajjDashboardHttpError',
      status: HTTP_NOT_FOUND,
    });
  });
});

describe('uploadHajjRegistrationDocument', () => {
  const file = new File(['png'], 'nusuk-pasfoto.png', { type: 'image/png' });

  it('posts kind and file as a form with the token and organisation', async () => {
    const fetchMock = stubFetch(Response.json({ ok: true }, { status: HTTP_CREATED }));

    await expect(uploadHajjRegistrationDocument('reg/1', { kind: 'photo' }, file)).resolves.toEqual(
      {
        ok: true,
      },
    );

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/organizer/hajj/registrations/reg%2F1/documents');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ Authorization: 'Bearer token', 'X-Organization-Id': 'org-1' });
    const body = init.body as FormData;
    expect(body.get('kind')).toBe('photo');
    expect((body.get('file') as File).name).toBe('nusuk-pasfoto.png');
  });

  it('names the person the file belongs to', async () => {
    const fetchMock = stubFetch(Response.json({ ok: true }, { status: HTTP_CREATED }));

    await uploadHajjRegistrationDocument('reg-1', { kind: 'photo', personId: 'person-2' }, file);

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.body as FormData).get('person_id')).toBe('person-2');
  });

  it('returns the status and the Dutch message of a refusal', async () => {
    stubFetch(
      Response.json(
        { code: 'ALREADY_PRESENT', error: 'Dit document is al aangeleverd.' },
        { status: HTTP_CONFLICT },
      ),
    );

    await expect(
      uploadHajjRegistrationDocument('reg-1', { kind: 'passport' }, file),
    ).resolves.toEqual({
      ok: false,
      status: HTTP_CONFLICT,
      message: 'Dit document is al aangeleverd.',
    });
  });

  it('returns no message when the body is not the expected JSON', async () => {
    stubFetch(new Response('gateway', { status: HTTP_SERVER_ERROR }));

    await expect(uploadHajjRegistrationDocument('reg-1', { kind: 'photo' }, file)).resolves.toEqual(
      {
        ok: false,
        status: HTTP_SERVER_ERROR,
        message: null,
      },
    );
  });
});

describe('sendHajjRequest', () => {
  it('sends JSON with the session token and returns the answer', async () => {
    const fetchMock = stubFetch(Response.json({ ok: true }, { status: HTTP_CREATED }));

    await expect(sendHajjRequest('/x', 'PATCH', { a: 1 })).resolves.toEqual({
      ok: true,
      data: { ok: true },
    });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/x');
    expect(init.method).toBe('PATCH');
    expect(init.body).toBe('{"a":1}');
    expect(init.headers).toMatchObject({
      Authorization: 'Bearer token',
      'Content-Type': 'application/json',
    });
  });

  it('returns a refusal with its code, sentence and fields', async () => {
    stubFetch(
      Response.json(
        { code: 'DUPLICATE_PASSPORT', error: 'Al aangemeld.', fields: ['roomType'] },
        { status: HTTP_CONFLICT },
      ),
    );

    await expect(sendHajjRequest('/x', 'POST')).resolves.toEqual({
      ok: false,
      status: HTTP_CONFLICT,
      code: 'DUPLICATE_PASSPORT',
      message: 'Al aangemeld.',
      fields: ['roomType'],
    });
  });

  it('has no sentence for an answer that is not JSON', async () => {
    stubFetch(new Response('<html>', { status: HTTP_SERVER_ERROR }));

    await expect(sendHajjRequest('/x', 'POST')).resolves.toEqual({
      ok: false,
      status: HTTP_SERVER_ERROR,
      code: null,
      message: null,
      fields: [],
    });
  });
});
