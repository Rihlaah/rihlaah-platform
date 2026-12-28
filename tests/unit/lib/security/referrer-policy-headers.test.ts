import { getPathMatch } from 'next/dist/shared/lib/router/utils/path-match';

import { describe, expect, it } from 'vitest';

import { PRIVATE_LINK_PAGES } from '@/lib/private-link/private-link-pages';

import nextConfig from '../../../../next.config';

// The pages behind a mailed link carry their token in the query string. Their response already says
// "send no referrer", before the page's own meta tag is read (cards #618, #587 and #768).

/** The value a response gets for one header: the rules apply in order and a later one wins. */
async function headerOf(pathname: string, key: string): Promise<string | undefined> {
  const rules = await nextConfig.headers!();
  return rules
    .filter((rule) => !rule.has && getPathMatch(rule.source, { strict: true })(pathname) !== false)
    .flatMap((rule) => rule.headers)
    .filter((header) => header.key === key)
    .at(-1)?.value;
}

describe('the Referrer-Policy header', () => {
  it.each([
    '/hadj/acme/hadj-2027/pakket',
    '/hadj/hadj-2027/pakket',
    '/activeren',
    '/reset-password',
    '/e-mail-bevestigen',
    ...PRIVATE_LINK_PAGES.map((page) => page.path),
  ])('is no-referrer on %s', async (pathname) => {
    expect(await headerOf(pathname, 'Referrer-Policy')).toBe('no-referrer');
  });

  it.each([
    '/',
    '/hadj/acme/hadj-2027',
    '/hadj/hadj-2027',
    '/hadj/pakket',
    '/booking/success',
    '/dashboard/organisator/hadj/seizoenen/1/pakketten',
  ])('keeps the default on %s', async (pathname) => {
    expect(await headerOf(pathname, 'Referrer-Policy')).toBe('strict-origin-when-cross-origin');
  });

  it('leaves the other security headers on the package page', async () => {
    expect(await headerOf('/hadj/acme/hadj-2027/pakket', 'X-Frame-Options')).toBe('DENY');
  });
});

describe('the X-Robots-Tag header', () => {
  it.each(PRIVATE_LINK_PAGES.map((page) => page.path))('is noindex on %s', async (pathname) => {
    expect(await headerOf(pathname, 'X-Robots-Tag')).toBe('noindex, nofollow');
  });

  it.each(['/', '/hadj/acme/hadj-2027', '/booking/success'])(
    'is not sent on %s',
    async (pathname) => {
      expect(await headerOf(pathname, 'X-Robots-Tag')).toBeUndefined();
    },
  );
});
