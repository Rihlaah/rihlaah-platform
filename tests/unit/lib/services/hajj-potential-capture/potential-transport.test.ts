// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createPotentialTransport } from '@/lib/services/hajj-potential-capture/potential-transport';

// Card #860: the browser requests: plain text, alive after the page, with a fallback.

const URL_PATH = '/api/public/hajj/demo/2027/potentials';
const TOKEN_BYTES = 24;
const REQUEST = { token: 'a1'.repeat(TOKEN_BYTES), revision: 1, fields: { first_name: 'Anass' } };
const fetchSpy = vi.fn();
const sendBeacon = vi.fn();

beforeEach(() => {
  fetchSpy.mockReset().mockResolvedValue(new Response(null, { status: 204 }));
  sendBeacon.mockReset().mockReturnValue(true);
  vi.stubGlobal('fetch', fetchSpy);
  vi.stubGlobal('navigator', { sendBeacon });
});
afterEach(() => vi.unstubAllGlobals());

describe('createPotentialTransport', () => {
  it('posts a save that survives leaving the page', async () => {
    const answer = await createPotentialTransport(URL_PATH).save(REQUEST);
    expect(answer).toEqual({ status: 204 });
    expect(fetchSpy).toHaveBeenCalledWith(
      URL_PATH,
      expect.objectContaining({ method: 'POST', keepalive: true, body: JSON.stringify(REQUEST) }),
    );
  });

  it('passes on how long to wait', async () => {
    fetchSpy.mockResolvedValue(
      new Response(null, { status: 429, headers: { 'Retry-After': '30' } }),
    );
    const answer = await createPotentialTransport(URL_PATH).save(REQUEST);
    expect(answer).toEqual({ status: 429, retryAfterSeconds: 30 });
  });

  it('sends a beacon as plain text', async () => {
    createPotentialTransport(URL_PATH).beacon(REQUEST);
    const [url, blob] = sendBeacon.mock.calls[0] as [string, Blob];
    expect(url).toBe(URL_PATH);
    expect(blob.type).toContain('text/plain');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it.each([
    ['refuses', () => sendBeacon.mockReturnValue(false)],
    ['has none', () => vi.stubGlobal('navigator', {})],
  ])('falls back to fetch when the browser %s', (_label, prepare) => {
    prepare();
    fetchSpy.mockRejectedValue(new Error('offline'));
    expect(() => createPotentialTransport(URL_PATH).beacon(REQUEST)).not.toThrow();
    expect(fetchSpy).toHaveBeenCalledWith(URL_PATH, expect.objectContaining({ keepalive: true }));
  });
});
