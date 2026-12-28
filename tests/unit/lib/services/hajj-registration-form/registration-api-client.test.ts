import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { uploadHajjDocumentRequest } from '@/lib/services/hajj-registration-form/registration-api-client';

// Card #683: iOS Safari can drop the first upload request; the upload retries once on a network failure.

const HTTP_OK = 200;
const HTTP_PAYLOAD_TOO_LARGE = 413;
const HTTP_UNPROCESSABLE = 422;
const fetchMock = vi.fn();
const input = {
  apiBase: '/api/public/hajj/org/season',
  draft: { id: 'draft-1', token: 'token-1', createdAt: 0 },
  personKey: 0,
  kind: 'pasfoto' as const,
  file: new File(['png'], 'nusuk-pasfoto.png', { type: 'image/png' }),
};

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status });
}

async function uploadWithTimers() {
  const pending = uploadHajjDocumentRequest(input);
  await vi.runAllTimersAsync();
  return pending;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

describe('uploadHajjDocumentRequest retry', () => {
  it('succeeds when the first attempt fails on the network and the second works', async () => {
    fetchMock
      .mockRejectedValueOnce(new TypeError('Load failed'))
      .mockResolvedValueOnce(jsonResponse(HTTP_OK, { path: 'a/b.png' }));

    const result = await uploadWithTimers();

    expect(result).toEqual({ ok: true, path: 'a/b.png' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('returns the NETWORK failure when both attempts fail', async () => {
    fetchMock.mockRejectedValue(new TypeError('Load failed'));

    const result = await uploadWithTimers();

    expect(result).toMatchObject({ ok: false, status: 0, code: 'NETWORK' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not retry a server answer such as a 4xx', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(HTTP_PAYLOAD_TOO_LARGE, { error: 'Te groot', code: 'TOO_LARGE' }),
    );

    const result = await uploadWithTimers();

    expect(result).toMatchObject({ ok: false, status: HTTP_PAYLOAD_TOO_LARGE, code: 'TOO_LARGE' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('what the upload sends and reads', () => {
  it('sends the draft token as a field and as a header', async () => {
    fetchMock.mockResolvedValue(jsonResponse(HTTP_OK, { path: 'a/b.png' }));

    await uploadWithTimers();

    const [, init] = fetchMock.mock.calls[0]!;
    expect((init.body as FormData).get('draft_token')).toBe('token-1');
    expect(init.headers).toEqual({ 'x-draft-token': 'token-1' });
  });

  it('keeps the reason of a refused picture', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(HTTP_UNPROCESSABLE, {
        error: 'Geen PNG',
        code: 'INVALID',
        reason: 'invalid_file',
      }),
    );

    expect(await uploadWithTimers()).toMatchObject({ reason: 'invalid_file' });
  });
});
