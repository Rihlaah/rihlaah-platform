import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  openPackage,
  reportNoPackageBought,
  savePackage,
  uploadPackageFile,
} from '@/lib/services/hajj-package/page/package-api-client';

// Card #768: the calls of the package page. The token travels in the body of a POST only.

const TOKEN_PAIRS = 32;
const INVALID_STATUS = 422;
const TOKEN = 'ab'.repeat(TOKEN_PAIRS);
const fetchMock = vi.fn();

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

function lastCall() {
  const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit];
  return { url, init, headers: init.headers as Record<string, string> };
}

beforeEach(() => {
  fetchMock.mockReset().mockImplementation(async () => reply({ state: 'open' }));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('a call of the package page', () => {
  it.each([
    ['open', () => openPackage('acme', TOKEN), { token: TOKEN }],
    ['no-package', () => reportNoPackageBought('acme', TOKEN), { token: TOKEN }],
    ['save', () => savePackage('acme', { token: TOKEN, companions: [] }), { companions: [] }],
  ])('posts "%s" with the token in the body', async (name, call, body) => {
    await call();

    const { url, init, headers } = lastCall();
    expect(url).toBe(`/api/public/hajj/package/${name}`);
    expect(url).not.toContain(TOKEN);
    expect(init.method).toBe('POST');
    expect(init.cache).toBe('no-store');
    expect(init.credentials).toBe('same-origin');
    expect(headers['x-hajj-organization']).toBe('acme');
    expect(headers['content-type']).toBe('application/json');
    expect(JSON.parse(init.body as string)).toMatchObject({ token: TOKEN, ...body });
  });

  it('posts a file as a form and answers with its reference', async () => {
    fetchMock.mockImplementation(async () => reply({ path: 'main/passport_1.jpg' }));

    const result = await uploadPackageFile('acme', {
      token: TOKEN,
      personKey: 'main',
      kind: 'passport',
      file: new File(['x'], 'x.jpg', { type: 'image/jpeg' }),
    });

    const { url, init, headers } = lastCall();
    const form = init.body as FormData;
    expect(url).toBe('/api/public/hajj/package/upload');
    expect(headers).toEqual({ 'x-hajj-organization': 'acme' });
    expect(form.get('token')).toBe(TOKEN);
    expect(form.get('person_key')).toBe('main');
    expect(form.get('kind')).toBe('passport');
    expect(form.get('file')).toBeInstanceOf(File);
    expect(result).toEqual({ ok: true, data: { path: 'main/passport_1.jpg' } });
  });

  it('passes the server’s code, sentence and fields on', async () => {
    fetchMock.mockImplementation(async () =>
      reply(
        { code: 'INVALID', error: 'Niet geldig', fields: { package_id: 'Kies' } },
        INVALID_STATUS,
      ),
    );

    expect(await openPackage('acme', TOKEN)).toEqual({
      ok: false,
      status: 422,
      code: 'INVALID',
      message: 'Niet geldig',
      fields: { package_id: 'Kies' },
    });
  });

  it('reports a failed connection or an unreadable answer without a sentence', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    expect(await openPackage('acme', TOKEN)).toMatchObject({
      ok: false,
      status: 0,
      code: 'NETWORK',
      message: '',
    });

    fetchMock.mockImplementationOnce(async () => new Response('<html>', { status: 502 }));
    expect(await openPackage('acme', TOKEN)).toMatchObject({
      ok: false,
      status: 502,
      code: 'NETWORK',
    });
  });
});
