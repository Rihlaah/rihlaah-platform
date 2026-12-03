import { describe, expect, it } from 'vitest';

import {
  type CrossSiteRequestFacts,
  decideCrossSiteRequest,
  hasSessionCookie,
  isCookieAuthenticatedMutation,
  isSameOrigin,
  ORIGIN_NOT_ALLOWED,
  requestHostOf,
} from '@/lib/security/cross-site-request';

// Card #587 (M3): cross-site state-changing API requests that ride on the
// session cookie are refused; everything else is left alone.

const APP_HOST = 'app.rihlaah.com';
const SAME_ORIGIN = `https://${APP_HOST}`;
const FOREIGN_ORIGIN = 'https://evil.example';
const REFUSED = { allowed: false, code: ORIGIN_NOT_ALLOWED };
const ALLOWED = { allowed: true };

function facts(overrides: Partial<CrossSiteRequestFacts> = {}): CrossSiteRequestFacts {
  return {
    method: 'POST',
    pathname: '/api/trips',
    origin: SAME_ORIGIN,
    secFetchSite: 'same-origin',
    requestHost: APP_HOST,
    hasSessionCookie: true,
    ...overrides,
  };
}

describe('hasSessionCookie', () => {
  it.each([
    [['sb-abcd-auth-token'], true],
    [['sb-abcd-auth-token.0', 'sb-abcd-auth-token.1'], true],
    [['theme', 'sb-test-project-auth-token'], true],
    [['sb-abcd-auth-token-code-verifier'], false],
    [['sb-access-token'], false],
    [['theme', '_ga'], false],
    [[], false],
  ])('%j -> %s', (names, expected) => {
    expect(hasSessionCookie(names)).toBe(expected);
  });
});

describe('requestHostOf', () => {
  it.each([
    ['app.rihlaah.com', 'internal.vercel.app', 'app.rihlaah.com'],
    ['app.rihlaah.com, proxy.example', 'internal', 'app.rihlaah.com'],
    [null, 'app.rihlaah.com', 'app.rihlaah.com'],
    ['', 'app.rihlaah.com', 'app.rihlaah.com'],
    [null, null, null],
  ])('forwarded %j, host %j -> %j', (forwarded, host, expected) => {
    expect(requestHostOf(forwarded, host)).toBe(expected);
  });
});

describe('isSameOrigin', () => {
  it.each([
    ['https://app.rihlaah.com', 'app.rihlaah.com', true],
    ['https://APP.rihlaah.com', 'app.rihlaah.com', true],
    ['https://app.rihlaah.com', 'APP.RIHLAAH.COM', true],
    ['http://localhost:3000', 'localhost:3000', true],
    ['https://app.rihlaah.com:443', 'app.rihlaah.com', true],
    ['http://localhost:3001', 'localhost:3000', false],
    ['https://book.rihlaah.com', 'app.rihlaah.com', false],
    ['https://app.rihlaah.com.evil.example', 'app.rihlaah.com', false],
    ['https://evil.example', 'app.rihlaah.com', false],
    ['null', 'app.rihlaah.com', false],
    ['', 'app.rihlaah.com', false],
    ['not a url', 'app.rihlaah.com', false],
    ['ftp://app.rihlaah.com', 'app.rihlaah.com', false],
    ['https://app.rihlaah.com', null, false],
  ])('%j on %j -> %s', (origin, host, expected) => {
    expect(isSameOrigin(origin, host)).toBe(expected);
  });
});

describe('isCookieAuthenticatedMutation — which requests the rule covers', () => {
  it.each(['POST', 'PUT', 'PATCH', 'DELETE', 'post', 'delete'])('covers %s', (method) => {
    expect(isCookieAuthenticatedMutation(facts({ method }))).toBe(true);
  });

  it.each(['GET', 'HEAD', 'OPTIONS'])('leaves %s alone', (method) => {
    expect(isCookieAuthenticatedMutation(facts({ method }))).toBe(false);
  });

  it('leaves a request without a session cookie alone (bearer, anonymous)', () => {
    expect(isCookieAuthenticatedMutation(facts({ hasSessionCookie: false }))).toBe(false);
  });

  it.each([
    '/api',
    '/api/trips',
    '/api/auth/create-user',
    '/api/auth/delete-user',
    '/api/admin-org-session',
    '/api/bookingx',
    '/api/internalx',
    '/api/publicity',
  ])('covers %s', (pathname) => {
    expect(isCookieAuthenticatedMutation(facts({ pathname }))).toBe(true);
  });

  it.each([
    '/dashboard/organisator',
    '/apix',
    '/api/internal',
    '/api/internal/send-payment-receipt',
    '/api/webhooks/stripe',
    '/api/cron/daily-checks',
    '/api/booking',
    '/api/booking/create',
    '/api/booking/abc/checkout',
    '/api/public/passport-update',
    '/api/health/booking',
  ])('leaves %s alone', (pathname) => {
    expect(isCookieAuthenticatedMutation(facts({ pathname }))).toBe(false);
  });
});

describe('decideCrossSiteRequest — Origin present', () => {
  it.each([
    [SAME_ORIGIN, 'same-origin', ALLOWED],
    [SAME_ORIGIN, null, ALLOWED],
    [FOREIGN_ORIGIN, 'cross-site', REFUSED],
    [FOREIGN_ORIGIN, null, REFUSED],
    // A same-site sibling still carries the Lax cookie: refused.
    ['https://book.rihlaah.com', 'same-site', REFUSED],
    ['https://staging.app.rihlaah.com', 'same-site', REFUSED],
    // Sandboxed frames and cross-origin redirects send `Origin: null`.
    ['null', 'cross-site', REFUSED],
    ['null', null, REFUSED],
    // Origin decides when present, even if Sec-Fetch-Site disagrees.
    [FOREIGN_ORIGIN, 'same-origin', REFUSED],
    [SAME_ORIGIN, 'cross-site', ALLOWED],
  ])('Origin %j, Sec-Fetch-Site %j', (origin, secFetchSite, expected) => {
    expect(decideCrossSiteRequest(facts({ origin, secFetchSite }))).toEqual(expected);
  });
});

describe('decideCrossSiteRequest — Origin absent', () => {
  it.each([
    ['cross-site', REFUSED],
    ['CROSS-SITE', REFUSED],
    ['same-site', ALLOWED],
    ['same-origin', ALLOWED],
    ['none', ALLOWED],
    [null, ALLOWED],
  ])('Sec-Fetch-Site %j', (secFetchSite, expected) => {
    expect(decideCrossSiteRequest(facts({ origin: null, secFetchSite }))).toEqual(expected);
  });
});

describe('decideCrossSiteRequest — requests outside the rule pass whatever their origin', () => {
  it.each<[string, Partial<CrossSiteRequestFacts>]>([
    ['a GET', { method: 'GET' }],
    ['a HEAD', { method: 'HEAD' }],
    ['a bearer-only call (no session cookie)', { hasSessionCookie: false }],
    ['a page POST (Server Action)', { pathname: '/dashboard/organisator/reizen' }],
    ['a webhook', { pathname: '/api/webhooks/stripe' }],
    ['an internal mail route', { pathname: '/api/internal/send-booking-confirmation' }],
    ['a cron route', { pathname: '/api/cron/daily-checks' }],
    ['the public booking API', { pathname: '/api/booking/create' }],
    ['the public passport update', { pathname: '/api/public/passport-update' }],
  ])('%s', (_label, overrides) => {
    const decision = decideCrossSiteRequest(
      facts({ origin: FOREIGN_ORIGIN, secFetchSite: 'cross-site', ...overrides }),
    );

    expect(decision).toEqual(ALLOWED);
  });

  it('refuses the same request once it carries a session cookie and a foreign Origin', () => {
    expect(decideCrossSiteRequest(facts({ origin: FOREIGN_ORIGIN }))).toEqual(REFUSED);
  });

  it('refuses on the host the browser addressed, not a forwarded internal host', () => {
    const decision = decideCrossSiteRequest(facts({ requestHost: 'internal.vercel.app' }));

    expect(decision).toEqual(REFUSED);
  });
});
