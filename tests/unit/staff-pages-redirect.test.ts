import { unstable_getResponseFromNextConfig } from 'next/experimental/testing/server';

import { describe, expect, it } from 'vitest';

import { staffPageRedirects } from '@/lib/routing/staff-pages';

// Card #869: the staff pages moved from /begeleiders to /medewerkers; old bookmarks keep working.

const ORIGIN = 'https://app.rihlaah.test';
const OLD = '/dashboard/organisator/begeleiders';
const NEW = '/dashboard/organisator/medewerkers';

async function locationOf(path: string): Promise<string | null> {
  const response = await unstable_getResponseFromNextConfig({
    url: `${ORIGIN}${path}`,
    nextConfig: { redirects: async () => staffPageRedirects() },
  });
  return response.headers.get('location');
}

describe('old staff page addresses', () => {
  it.each([
    [OLD, NEW],
    [`${OLD}/nieuw`, `${NEW}/nieuw`],
    [`${OLD}/guide-1`, `${NEW}/guide-1`],
    [`${OLD}/guide-1?tab=travels`, `${NEW}/guide-1?tab=travels`],
  ])('sends %s to %s', async (from, to) => {
    expect(await locationOf(from)).toBe(`${ORIGIN}${to}`);
  });

  it('leaves the new addresses alone', async () => {
    expect(await locationOf(NEW)).toBeNull();
  });
});
