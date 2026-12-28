import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  bookingBaseUrlFor,
  bookingHostAction,
  bookingHostFromHeaders,
  bookingOriginFor,
  bookingResultPathFor,
  bookingReturnBaseFor,
  bookingServerActionOrigins,
  buildBookingUrl,
  customBookingDomainHostFor,
  customBookingDomainOrg,
  hajjPublicBasePath,
  isBookingHost,
  isSharedBookingHost,
} from '@/lib/utils/booking-domain-utils';

const CUSTOM_DOMAINS =
  'product.demotravel.nl=umrah-travel, Product.CelebrityHajj.nl=celebrityhajj, malformed-entry';

function withCustomDomains(value?: string) {
  if (value === undefined) {
    delete process.env.BOOKING_CUSTOM_DOMAINS;
    return;
  }
  process.env.BOOKING_CUSTOM_DOMAINS = value;
}

describe('isBookingHost', () => {
  it('accepts the booking apex host', () => {
    expect(isBookingHost('book.rihlaah.com')).toBe(true);
  });

  it('accepts the staging booking host', () => {
    expect(isBookingHost('staging.book.rihlaah.com')).toBe(true);
  });

  it('accepts the test booking host', () => {
    expect(isBookingHost('test.book.rihlaah.com')).toBe(true);
  });

  it('accepts the local booking host', () => {
    expect(isBookingHost('book.localhost')).toBe(true);
  });

  it('ignores the port', () => {
    expect(isBookingHost('book.localhost:3000')).toBe(true);
    expect(isBookingHost('book.rihlaah.com:443')).toBe(true);
  });

  it('matches case-insensitively', () => {
    expect(isBookingHost('BOOK.RIHLAAH.COM')).toBe(true);
  });

  it('rejects the app hosts', () => {
    expect(isBookingHost('app.rihlaah.com')).toBe(false);
    expect(isBookingHost('staging.app.rihlaah.com')).toBe(false);
  });

  it('rejects a host that merely ends in the apex without a label boundary', () => {
    expect(isBookingHost('notbook.rihlaah.com')).toBe(false);
  });

  it('rejects plain localhost', () => {
    expect(isBookingHost('localhost:3000')).toBe(false);
  });

  it('rejects a missing host', () => {
    expect(isBookingHost(null)).toBe(false);
    expect(isBookingHost('')).toBe(false);
  });
});

describe('bookingBaseUrlFor', () => {
  it('returns the https origin for the booking apex', () => {
    expect(bookingBaseUrlFor('book.rihlaah.com')).toBe('https://book.rihlaah.com');
  });

  it('keeps the environment label', () => {
    expect(bookingBaseUrlFor('staging.book.rihlaah.com')).toBe('https://staging.book.rihlaah.com');
    expect(bookingBaseUrlFor('test.book.rihlaah.com')).toBe('https://test.book.rihlaah.com');
  });

  it('strips an explicit port from real booking hosts', () => {
    expect(bookingBaseUrlFor('book.rihlaah.com:443')).toBe('https://book.rihlaah.com');
  });

  it('uses http and keeps the port for the local booking host', () => {
    expect(bookingBaseUrlFor('book.localhost:3000')).toBe('http://book.localhost:3000');
    expect(bookingBaseUrlFor('book.localhost')).toBe('http://book.localhost');
  });

  it('matches case-insensitively', () => {
    expect(bookingBaseUrlFor('BOOK.RIHLAAH.COM')).toBe('https://book.rihlaah.com');
  });

  it('returns null for app hosts, so the legacy base URL applies', () => {
    expect(bookingBaseUrlFor('app.rihlaah.com')).toBeNull();
    expect(bookingBaseUrlFor('test.app.rihlaah.com')).toBeNull();
  });

  it('returns null for non-booking hosts and a missing host', () => {
    expect(bookingBaseUrlFor('notbook.rihlaah.com')).toBeNull();
    expect(bookingBaseUrlFor('localhost:3000')).toBeNull();
    expect(bookingBaseUrlFor(null)).toBeNull();
    expect(bookingBaseUrlFor('')).toBeNull();
  });
});

describe('bookingHostFromHeaders', () => {
  it('falls back to the host when there is no origin header', () => {
    expect(bookingHostFromHeaders(null, 'book.rihlaah.com')).toBe('book.rihlaah.com');
  });

  it('falls back to the host when the origin does not parse as a URL', () => {
    expect(bookingHostFromHeaders('not-a-url', 'book.rihlaah.com')).toBe('book.rihlaah.com');
  });

  it('falls back to the booking host when the origin is not a booking host', () => {
    expect(bookingHostFromHeaders('https://example.com', 'book.rihlaah.com')).toBe(
      'book.rihlaah.com',
    );
  });

  it('returns null when neither the origin nor the host is a booking host', () => {
    expect(bookingHostFromHeaders('https://example.com', 'app.rihlaah.com')).toBeNull();
  });

  it('returns null when both origin and host are missing', () => {
    expect(bookingHostFromHeaders(null, null)).toBeNull();
  });
});

describe('bookingReturnBaseFor', () => {
  it('scopes the apex booking host by the organization slug', () => {
    expect(bookingReturnBaseFor('book.rihlaah.com', 'umrah-travel')).toBe(
      'https://book.rihlaah.com/umrah-travel',
    );
  });

  it('leaves the base unscoped when there is no org slug', () => {
    expect(bookingReturnBaseFor('book.rihlaah.com', null)).toBe('https://book.rihlaah.com');
  });

  it('keeps the port and scheme for the local booking host', () => {
    expect(bookingReturnBaseFor('book.localhost:3000', 'umrah-travel')).toBe(
      'http://book.localhost:3000/umrah-travel',
    );
  });

  it('returns null for a non-booking host', () => {
    expect(bookingReturnBaseFor('app.rihlaah.com', 'umrah-travel')).toBeNull();
    expect(bookingReturnBaseFor(null, 'umrah-travel')).toBeNull();
  });
});

describe('isSharedBookingHost', () => {
  it('accepts the apex, its environment subdomains and the local stand-in', () => {
    expect(isSharedBookingHost('book.rihlaah.com')).toBe(true);
    expect(isSharedBookingHost('staging.book.rihlaah.com')).toBe(true);
    expect(isSharedBookingHost('book.localhost:3000')).toBe(true);
  });

  it('rejects the app host, unknown hosts and a missing host', () => {
    expect(isSharedBookingHost('app.rihlaah.com')).toBe(false);
    expect(isSharedBookingHost('product.demotravel.nl')).toBe(false);
    expect(isSharedBookingHost(null)).toBe(false);
  });
});

describe('bookingResultPathFor', () => {
  it('scopes the result page by organization on the shared booking hosts', () => {
    expect(
      bookingResultPathFor({ host: 'book.rihlaah.com', orgSlug: 'umrah-travel', page: 'success' }),
    ).toBe('/umrah-travel/booking/success');
    expect(
      bookingResultPathFor({
        host: 'staging.book.rihlaah.com',
        orgSlug: 'umrah-travel',
        page: 'cancel',
      }),
    ).toBe('/umrah-travel/booking/cancel');
    expect(
      bookingResultPathFor({
        host: 'book.localhost:3000',
        orgSlug: 'umrah-travel',
        page: 'success',
      }),
    ).toBe('/umrah-travel/booking/success');
  });

  it('scopes the return page by organization on the shared booking hosts', () => {
    expect(
      bookingResultPathFor({ host: 'book.rihlaah.com', orgSlug: 'umrah-travel', page: 'return' }),
    ).toBe('/umrah-travel/booking/return');
  });

  it('keeps the bare return path on the app host', () => {
    expect(
      bookingResultPathFor({ host: 'app.rihlaah.com', orgSlug: 'umrah-travel', page: 'return' }),
    ).toBe('/booking/return');
  });

  it('encodes the organization slug', () => {
    expect(
      bookingResultPathFor({ host: 'book.rihlaah.com', orgSlug: 'a b/c', page: 'success' }),
    ).toBe('/a%20b%2Fc/booking/success');
  });

  it('keeps the bare path on the app host and on any host it does not own', () => {
    expect(
      bookingResultPathFor({ host: 'app.rihlaah.com', orgSlug: 'umrah-travel', page: 'success' }),
    ).toBe('/booking/success');
    expect(
      bookingResultPathFor({
        host: 'product.demotravel.nl',
        orgSlug: 'umrah-travel',
        page: 'cancel',
      }),
    ).toBe('/booking/cancel');
    expect(bookingResultPathFor({ host: null, orgSlug: 'umrah-travel', page: 'success' })).toBe(
      '/booking/success',
    );
  });

  it('keeps the bare path when there is no organization slug', () => {
    expect(bookingResultPathFor({ host: 'book.rihlaah.com', orgSlug: null, page: 'success' })).toBe(
      '/booking/success',
    );
    expect(
      bookingResultPathFor({ host: 'book.rihlaah.com', orgSlug: undefined, page: 'success' }),
    ).toBe('/booking/success');
  });
});

describe('bookingOriginFor', () => {
  it('maps an app origin to the booking origin', () => {
    expect(bookingOriginFor('https://app.rihlaah.com')).toBe('https://book.rihlaah.com');
  });

  it('keeps the environment label and the protocol', () => {
    expect(bookingOriginFor('https://staging.app.rihlaah.com')).toBe(
      'https://staging.book.rihlaah.com',
    );
    expect(bookingOriginFor('http://test.app.rihlaah.com')).toBe('http://test.book.rihlaah.com');
  });

  it('returns null for a non-app origin', () => {
    expect(bookingOriginFor('http://localhost:3000')).toBeNull();
    expect(bookingOriginFor('https://book.rihlaah.com')).toBeNull();
  });

  it('returns null for a host that merely ends in the app apex', () => {
    expect(bookingOriginFor('https://notapp.rihlaah.com')).toBeNull();
  });
});

describe('buildBookingUrl', () => {
  it('builds a branded booking URL when the origin is an app host', () => {
    expect(buildBookingUrl('https://app.rihlaah.com', 'acme', 'umrah-2026')).toBe(
      'https://book.rihlaah.com/acme/umrah-2026',
    );
  });

  it('falls back to the /book path on non-app origins', () => {
    expect(buildBookingUrl('http://localhost:3000', 'acme', 'umrah-2026')).toBe(
      'http://localhost:3000/book/acme/umrah-2026',
    );
  });
});

describe('bookingHostAction — serve', () => {
  it('serves the booking flow paths as-is', () => {
    expect(bookingHostAction('/booking')).toEqual({ kind: 'serve' });
    expect(bookingHostAction('/booking/success')).toEqual({ kind: 'serve' });
  });

  it('serves the payment paths as-is', () => {
    expect(bookingHostAction('/pay')).toEqual({ kind: 'serve' });
    expect(bookingHostAction('/pay/abc-123')).toEqual({ kind: 'serve' });
  });

  it('serves the booking-flow api and _next paths as-is', () => {
    expect(bookingHostAction('/api/booking')).toEqual({ kind: 'serve' });
    expect(bookingHostAction('/api/booking/create')).toEqual({ kind: 'serve' });
    expect(bookingHostAction('/api/public/trips')).toEqual({ kind: 'serve' });
    expect(bookingHostAction('/api/health')).toEqual({ kind: 'serve' });
    expect(bookingHostAction('/_next')).toEqual({ kind: 'serve' });
    expect(bookingHostAction('/_next/static/chunk.js')).toEqual({ kind: 'serve' });
  });

  it('refuses non-booking api paths instead of widening the exposed surface', () => {
    expect(bookingHostAction('/api')).toEqual({ kind: 'not-found-page' });
    expect(bookingHostAction('/api/admin/users')).toEqual({ kind: 'not-found-page' });
    expect(bookingHostAction('/api/organizer/stripe-connect')).toEqual({ kind: 'not-found-page' });
    expect(bookingHostAction('/api/internal/reset')).toEqual({ kind: 'not-found-page' });
  });

  it('serves favicon.ico as-is', () => {
    expect(bookingHostAction('/favicon.ico')).toEqual({ kind: 'serve' });
  });

  it('does not treat a prefix look-alike as a serve path', () => {
    expect(bookingHostAction('/bookingx')).toEqual({ kind: 'not-found-page' });
    expect(bookingHostAction('/payx')).toEqual({ kind: 'not-found-page' });
    expect(bookingHostAction('/apix')).toEqual({ kind: 'not-found-page' });
  });
});

describe('bookingHostAction — redirect', () => {
  it('strips the /book prefix from a booking page path', () => {
    expect(bookingHostAction('/book/acme/umrah-2026')).toEqual({
      kind: 'redirect',
      path: '/acme/umrah-2026',
    });
  });

  it('strips the /book prefix from a single-segment path', () => {
    expect(bookingHostAction('/book/acme')).toEqual({ kind: 'redirect', path: '/acme' });
  });

  it('redirects a bare /book to the root', () => {
    expect(bookingHostAction('/book')).toEqual({ kind: 'redirect', path: '/' });
    expect(bookingHostAction('/book/')).toEqual({ kind: 'redirect', path: '/' });
  });
});

describe('bookingHostAction — rewrite', () => {
  it('rewrites an org/trip path onto the booking route', () => {
    expect(bookingHostAction('/acme/umrah-2026')).toEqual({
      kind: 'rewrite',
      path: '/book/acme/umrah-2026',
    });
  });

  it('tolerates a trailing slash', () => {
    expect(bookingHostAction('/acme/umrah-2026/')).toEqual({
      kind: 'rewrite',
      path: '/book/acme/umrah-2026',
    });
  });
});

describe('bookingHostAction — not-found page', () => {
  it('answers the root itself instead of leaving for the app host', () => {
    expect(bookingHostAction('/')).toEqual({ kind: 'not-found-page' });
  });

  it('answers single-segment app paths itself', () => {
    expect(bookingHostAction('/login')).toEqual({ kind: 'not-found-page' });
    expect(bookingHostAction('/dashboard')).toEqual({ kind: 'not-found-page' });
  });

  it('answers paths deeper than org/trip itself', () => {
    expect(bookingHostAction('/dashboard/organisator/reizen')).toEqual({ kind: 'not-found-page' });
  });
});

describe('bookingHostAction — org-scoped booking result (apex)', () => {
  it('rewrites the org-scoped success path onto /booking/success', () => {
    expect(bookingHostAction('/umrah-travel/booking/success')).toEqual({
      kind: 'rewrite',
      path: '/booking/success',
    });
  });

  it('rewrites the org-scoped cancel path onto /booking/cancel', () => {
    expect(bookingHostAction('/umrah-travel/booking/cancel')).toEqual({
      kind: 'rewrite',
      path: '/booking/cancel',
    });
  });

  it('rewrites the org-scoped return path onto /booking/return', () => {
    expect(bookingHostAction('/umrah-travel/booking/return')).toEqual({
      kind: 'rewrite',
      path: '/booking/return',
    });
  });

  it('serves the bare return path as-is', () => {
    expect(bookingHostAction('/booking/return')).toEqual({ kind: 'serve' });
  });

  it('tolerates a trailing slash', () => {
    expect(bookingHostAction('/umrah-travel/booking/success/')).toEqual({
      kind: 'rewrite',
      path: '/booking/success',
    });
    expect(bookingHostAction('/umrah-travel/booking/cancel/')).toEqual({
      kind: 'rewrite',
      path: '/booking/cancel',
    });
  });
});

describe('custom booking domains', () => {
  const original = process.env.BOOKING_CUSTOM_DOMAINS;

  beforeEach(() => withCustomDomains(CUSTOM_DOMAINS));
  afterEach(() => withCustomDomains(original));

  describe('customBookingDomainHostFor', () => {
    it('returns the lower-cased host registered for the organization slug', () => {
      expect(customBookingDomainHostFor('celebrityhajj')).toBe('product.celebrityhajj.nl');
    });

    it('returns null for an organization without a custom domain', () => {
      expect(customBookingDomainHostFor('someone-else')).toBeNull();
    });

    it('picks up a change to the environment variable', () => {
      withCustomDomains('later.example.com=later-org');
      expect(customBookingDomainHostFor('later-org')).toBe('later.example.com');
      expect(customBookingDomainHostFor('celebrityhajj')).toBeNull();
    });
  });

  describe('customBookingDomainOrg', () => {
    it('resolves the organization that owns the domain', () => {
      expect(customBookingDomainOrg('product.demotravel.nl')).toBe('umrah-travel');
    });

    it('matches case-insensitively and ignores the port', () => {
      expect(customBookingDomainOrg('PRODUCT.celebrityhajj.NL:443')).toBe('celebrityhajj');
    });

    it('skips malformed entries instead of throwing', () => {
      expect(customBookingDomainOrg('malformed-entry')).toBeNull();
    });

    it('returns null for an unregistered host', () => {
      expect(customBookingDomainOrg('product.someoneelse.nl')).toBeNull();
      expect(customBookingDomainOrg(null)).toBeNull();
    });

    it('picks up a change to the environment variable', () => {
      withCustomDomains('later.example.com=later-org');
      expect(customBookingDomainOrg('later.example.com')).toBe('later-org');
      expect(customBookingDomainOrg('product.demotravel.nl')).toBeNull();
    });
  });

  describe('isBookingHost', () => {
    it('accepts a registered custom domain', () => {
      expect(isBookingHost('product.demotravel.nl')).toBe(true);
    });

    it('rejects an unregistered custom domain', () => {
      expect(isBookingHost('product.someoneelse.nl')).toBe(false);
    });

    it('rejects every custom domain when none are registered', () => {
      withCustomDomains(undefined);
      expect(isBookingHost('product.demotravel.nl')).toBe(false);
    });
  });

  // Card #190: this list is what next.config.ts feeds to
  // `experimental.serverActions.allowedOrigins`. A host missing from it makes
  // every Server Action on that domain's booking page fail with a 500.
  describe('bookingServerActionOrigins', () => {
    it('allows the booking apex and its environment subdomains', () => {
      // The apex is listed separately on purpose: Next.js's wildcard matcher
      // only matches subdomains, so `*.book.rihlaah.com` never covers the apex.
      expect(bookingServerActionOrigins()).toEqual(
        expect.arrayContaining(['book.rihlaah.com', '*.book.rihlaah.com']),
      );
    });

    it('allows every registered custom domain', () => {
      expect(bookingServerActionOrigins()).toEqual(
        expect.arrayContaining(['product.demotravel.nl', 'product.celebrityhajj.nl']),
      );
    });

    it('never allows an unregistered domain', () => {
      expect(bookingServerActionOrigins()).not.toContain('product.someoneelse.nl');
    });

    it('falls back to the booking hosts when no custom domain is registered', () => {
      withCustomDomains(undefined);
      expect(bookingServerActionOrigins()).toEqual(['book.rihlaah.com', '*.book.rihlaah.com']);
    });
  });

  // The Stripe success/cancel URLs are built from this. Before card #184 a
  // custom domain fell through to NEXT_PUBLIC_APP_URL, dropping the pilgrim
  // back on our host at the conversion moment.
  describe('bookingBaseUrlFor', () => {
    it('returns the custom domain itself', () => {
      expect(bookingBaseUrlFor('product.celebrityhajj.nl')).toBe(
        'https://product.celebrityhajj.nl',
      );
    });

    it('strips the port', () => {
      expect(bookingBaseUrlFor('product.demotravel.nl:443')).toBe('https://product.demotravel.nl');
    });

    it('still refuses an unregistered host', () => {
      expect(bookingBaseUrlFor('product.someoneelse.nl')).toBeNull();
    });
  });

  describe('bookingHostAction', () => {
    const host = 'product.demotravel.nl';

    it('serves the shared prefixes untouched', () => {
      expect(bookingHostAction('/_next/static/chunk.js', host)).toEqual({ kind: 'serve' });
      // Stripe returns here after payment.
      expect(bookingHostAction('/booking/success', host)).toEqual({ kind: 'serve' });
    });

    it('rewrites the bare trip slug to the organization booking page', () => {
      expect(bookingHostAction('/umrah-november-2037', host)).toEqual({
        kind: 'rewrite',
        path: '/book/umrah-travel/umrah-november-2037',
      });
    });

    it('canonicalizes the org-qualified form onto the bare slug', () => {
      expect(bookingHostAction('/umrah-travel/umrah-november-2037', host)).toEqual({
        kind: 'redirect',
        path: '/umrah-november-2037',
      });
    });

    it('canonicalizes the /book form onto the bare slug', () => {
      expect(bookingHostAction('/book/umrah-travel/umrah-november-2037', host)).toEqual({
        kind: 'redirect',
        path: '/umrah-november-2037',
      });
    });

    it('redirects the org-scoped success path onto the bare /booking/success form when the org matches', () => {
      expect(bookingHostAction('/umrah-travel/booking/success', host)).toEqual({
        kind: 'redirect',
        path: '/booking/success',
      });
    });

    it('redirects the org-scoped cancel path onto the bare /booking/cancel form when the org matches', () => {
      expect(bookingHostAction('/umrah-travel/booking/cancel', host)).toEqual({
        kind: 'redirect',
        path: '/booking/cancel',
      });
    });

    it('redirects the org-scoped return path onto the bare /booking/return form when the org matches', () => {
      expect(bookingHostAction('/umrah-travel/booking/return', host)).toEqual({
        kind: 'redirect',
        path: '/booking/return',
      });
    });

    it('404s the org-scoped return path when the org does not match this domain', () => {
      expect(bookingHostAction('/celebrityhajj/booking/return', host)).toEqual({
        kind: 'not-found',
      });
    });

    it('404s the org-scoped result path when the org does not match this domain', () => {
      expect(bookingHostAction('/celebrityhajj/booking/success', host)).toEqual({
        kind: 'not-found',
      });
    });

    it('refuses to serve another organization from this domain', () => {
      expect(bookingHostAction('/celebrityhajj/some-trip', host)).toEqual({ kind: 'not-found' });
      expect(bookingHostAction('/book/celebrityhajj/some-trip', host)).toEqual({
        kind: 'not-found',
      });
    });

    it('404s unknown paths instead of bouncing to the app host', () => {
      expect(bookingHostAction('/', host)).toEqual({ kind: 'not-found' });
      expect(bookingHostAction('/dashboard/organisator/reizen', host)).toEqual({
        kind: 'not-found',
      });
      expect(bookingHostAction('/book', host)).toEqual({ kind: 'not-found' });
    });

    it('leaves the booking apex hosts on their own behaviour', () => {
      expect(bookingHostAction('/umrah-travel/trip', 'book.rihlaah.com')).toEqual({
        kind: 'rewrite',
        path: '/book/umrah-travel/trip',
      });
      expect(bookingHostAction('/login', 'book.rihlaah.com')).toEqual({ kind: 'not-found-page' });
    });
  });

  // Behind a partner's reverse proxy, Host names our proxy target while Origin
  // still carries the branded domain — so a registered custom domain in the
  // Origin header must win over an apex booking host in the Host header.
  describe('bookingHostFromHeaders', () => {
    it('prefers a registered custom domain in the origin over an apex host header', () => {
      expect(bookingHostFromHeaders('https://product.demotravel.nl', 'book.rihlaah.com')).toBe(
        'product.demotravel.nl',
      );
    });
  });

  describe('bookingReturnBaseFor', () => {
    it('returns the custom domain unscoped, even though the org slug matches', () => {
      expect(bookingReturnBaseFor('product.demotravel.nl', 'umrah-travel')).toBe(
        'https://product.demotravel.nl',
      );
    });
  });

  describe('bookingResultPathFor', () => {
    it('keeps the bare path on a registered custom domain — the host implies the organization', () => {
      expect(
        bookingResultPathFor({
          host: 'product.demotravel.nl',
          orgSlug: 'umrah-travel',
          page: 'success',
        }),
      ).toBe('/booking/success');
      expect(
        bookingResultPathFor({
          host: 'product.demotravel.nl',
          orgSlug: 'umrah-travel',
          page: 'return',
        }),
      ).toBe('/booking/return');
    });
  });
});

describe('Hajj pages (card #683)', () => {
  beforeEach(() => withCustomDomains('celebrityhajj.nl=ch-org'));
  afterEach(() => withCustomDomains(undefined));

  it('serves /hadj/** as it is on a shared booking host', () => {
    expect(bookingHostAction('/hadj/ch-org/2027', 'book.rihlaah.com')).toEqual({ kind: 'serve' });
    expect(bookingHostAction('/hadj/ch-org/2027/fotos', 'staging.book.rihlaah.com')).toEqual({
      kind: 'serve',
    });
  });

  it('rewrites /hadj/<season>/** to /hadj/<org>/<season>/** on a custom domain', () => {
    expect(bookingHostAction('/hadj/2027', 'celebrityhajj.nl')).toEqual({
      kind: 'rewrite',
      path: '/hadj/ch-org/2027',
    });
    expect(bookingHostAction('/hadj/2027/fotos', 'celebrityhajj.nl')).toEqual({
      kind: 'rewrite',
      path: '/hadj/ch-org/2027/fotos',
    });
    expect(bookingHostAction('/hadj/2027/', 'celebrityhajj.nl')).toEqual({
      kind: 'rewrite',
      path: '/hadj/ch-org/2027/',
    });
  });

  it('redirects the long form with the domain own org slug onto the short one', () => {
    expect(bookingHostAction('/hadj/ch-org/2027/fotos', 'celebrityhajj.nl')).toEqual({
      kind: 'redirect',
      path: '/hadj/2027/fotos',
    });
  });

  it('answers a bare /hadj on a custom domain with nothing', () => {
    expect(bookingHostAction('/hadj', 'celebrityhajj.nl')).toEqual({ kind: 'not-found' });
  });

  it('leaves the booking behaviour of a custom domain unchanged', () => {
    expect(bookingHostAction('/some-trip', 'celebrityhajj.nl')).toEqual({
      kind: 'rewrite',
      path: '/book/ch-org/some-trip',
    });
  });
});

describe('Hajj trip-style season slugs (card #683)', () => {
  const SLUGS = ['hadj-mei-2027', 'hajj-premium-april-2028'];

  beforeEach(() => withCustomDomains('celebrityhajj.nl=ch-org'));
  afterEach(() => withCustomDomains(undefined));

  it.each(SLUGS)('serves /hadj/<org>/%s as it is on shared booking hosts', (slug) => {
    for (const host of ['book.rihlaah.com', 'staging.book.rihlaah.com']) {
      expect(bookingHostAction(`/hadj/ch-org/${slug}`, host)).toEqual({ kind: 'serve' });
      expect(bookingHostAction(`/hadj/ch-org/${slug}/fotos`, host)).toEqual({ kind: 'serve' });
    }
  });

  it.each(SLUGS)('rewrites /hadj/%s onto the org on a custom domain, with sub-paths', (slug) => {
    expect(bookingHostAction(`/hadj/${slug}`, 'celebrityhajj.nl')).toEqual({
      kind: 'rewrite',
      path: `/hadj/ch-org/${slug}`,
    });
    expect(bookingHostAction(`/hadj/${slug}/fotos`, 'celebrityhajj.nl')).toEqual({
      kind: 'rewrite',
      path: `/hadj/ch-org/${slug}/fotos`,
    });
  });

  it.each(SLUGS)('redirects the long form of %s on a custom domain onto the short one', (slug) => {
    expect(bookingHostAction(`/hadj/ch-org/${slug}/fotos`, 'celebrityhajj.nl')).toEqual({
      kind: 'redirect',
      path: `/hadj/${slug}/fotos`,
    });
  });

  it.each(SLUGS)(
    'builds the long base path of %s on a shared host and the short one on the own domain',
    (slug) => {
      const base = { orgSlug: 'ch-org', seasonSlug: slug };
      expect(hajjPublicBasePath({ ...base, requestHosts: ['book.rihlaah.com'] })).toBe(
        `/hadj/ch-org/${slug}`,
      );
      expect(hajjPublicBasePath({ ...base, requestHosts: ['celebrityhajj.nl'] })).toBe(
        `/hadj/${slug}`,
      );
    },
  );
});

describe('hajjPublicBasePath', () => {
  beforeEach(() => withCustomDomains('celebrityhajj.nl=ch-org'));
  afterEach(() => withCustomDomains(undefined));

  it('is the long form on a shared host', () => {
    expect(
      hajjPublicBasePath({
        orgSlug: 'ch-org',
        seasonSlug: '2027',
        requestHosts: ['book.rihlaah.com'],
      }),
    ).toBe('/hadj/ch-org/2027');
  });

  it('is the short form on the own custom domain', () => {
    expect(
      hajjPublicBasePath({
        orgSlug: 'ch-org',
        seasonSlug: '2027',
        requestHosts: ['celebrityhajj.nl'],
      }),
    ).toBe('/hadj/2027');
  });

  it('is the short form behind a proxy that reports the public host', () => {
    expect(
      hajjPublicBasePath({
        orgSlug: 'ch-org',
        seasonSlug: '2027',
        requestHosts: ['staging.book.rihlaah.com', 'celebrityhajj.nl'],
      }),
    ).toBe('/hadj/2027');
  });

  it('ignores a host that belongs to another organization or is unknown', () => {
    expect(
      hajjPublicBasePath({
        orgSlug: 'other',
        seasonSlug: '2027',
        requestHosts: ['celebrityhajj.nl', null, 'evil.example'],
      }),
    ).toBe('/hadj/other/2027');
  });
});

describe('bookingHostAction — site API (card #756)', () => {
  it('serves the server-to-server site API as-is on a booking host', () => {
    expect(bookingHostAction('/api/sites')).toEqual({ kind: 'serve' });
    expect(bookingHostAction('/api/sites/v1/trips')).toEqual({ kind: 'serve' });
  });

  it('keeps refusing a look-alike path', () => {
    expect(bookingHostAction('/api/sitesettings')).not.toEqual({ kind: 'serve' });
    expect(bookingHostAction('/api/sitesettings/x')).toEqual({ kind: 'not-found-page' });
  });
});
