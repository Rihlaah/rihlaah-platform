import { describe, expect, it } from 'vitest';

import { readJsonBody, requireJsonBody } from '@/lib/utils/read-json-response';

function htmlResponse(): Response {
  return new Response('<html><head></head><body>Sign in</body></html>', {
    status: 200,
    headers: { 'Content-Type': 'text/html' },
  });
}

describe('readJsonBody', () => {
  it('parses a JSON body', async () => {
    const response = Response.json({ url: 'https://x.test' });
    expect(await readJsonBody(response)).toEqual({ url: 'https://x.test' });
  });

  it('returns null for an HTML body (captive portal)', async () => {
    expect(await readJsonBody(htmlResponse())).toBeNull();
  });

  it('returns null for a JSON content type with a broken body', async () => {
    const response = new Response('{oops', { headers: { 'Content-Type': 'application/json' } });
    expect(await readJsonBody(response)).toBeNull();
  });
});

describe('requireJsonBody', () => {
  it('returns the parsed body', async () => {
    expect(await requireJsonBody(Response.json({ a: 1 }), 'fout')).toEqual({ a: 1 });
  });

  it('throws the given message for an HTML body', async () => {
    await expect(requireJsonBody(htmlResponse(), 'Probeer het opnieuw.')).rejects.toThrow(
      'Probeer het opnieuw.',
    );
  });
});
