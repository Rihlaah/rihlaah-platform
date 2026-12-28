import { getPathMatch } from 'next/dist/shared/lib/router/utils/path-match';

import { describe, expect, it } from 'vitest';

import { hostPinnedCorsHeaderRule } from '@/lib/security/host-pinned-cors';

function ruleAppliesTo(pathname: string): boolean {
  // Same matcher Next.js applies to a headers() source.
  const matchSource = getPathMatch(hostPinnedCorsHeaderRule().source, {
    removeUnnamedParams: true,
    strict: true,
  });
  return matchSource(pathname) !== false;
}

describe('hostPinnedCorsHeaderRule', () => {
  it('pins Access-Control-Allow-Origin to the requesting host', () => {
    const rule = hostPinnedCorsHeaderRule();

    expect(rule.has).toEqual([{ type: 'host', value: '(?<host>.*)' }]);
    expect(rule.headers).toEqual([{ key: 'Access-Control-Allow-Origin', value: 'https://:host' }]);
  });

  it.each(['/api/sites/v1/config', '/api/sites/v1/bookings/abc/result', '/api/sites/v1'])(
    'leaves the site API path %s without the header',
    (pathname) => {
      expect(ruleAppliesTo(pathname)).toBe(false);
    },
  );

  it.each([
    '/',
    '/dashboard',
    '/dashboard/organisator/boekingen',
    '/_next/static/chunks/x.js',
    '/api/booking/create',
    '/api/sitesearch',
    '/api/organizer/sites/v1',
  ])('keeps the header on %s', (pathname) => {
    expect(ruleAppliesTo(pathname)).toBe(true);
  });
});
