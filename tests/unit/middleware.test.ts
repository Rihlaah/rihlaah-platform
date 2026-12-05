import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { proxy as middleware } from '@/proxy';

function requestFor(url: string) {
  return new NextRequest(url, { headers: { host: new URL(url).host } });
}

describe('middleware on a booking host — rewrite', () => {
  it('rewrites an org/trip path onto the /book route and keeps the query', async () => {
    const response = await middleware(requestFor('https://book.rihlaah.com/acme/umrah-2026?x=1'));

    expect(response.headers.get('x-middleware-rewrite')).toBe(
      'https://book.rihlaah.com/book/acme/umrah-2026?x=1',
    );
    expect(response.headers.get('location')).toBeNull();
  });

  it('rewrites on the local booking host without losing the port', async () => {
    const response = await middleware(requestFor('http://book.localhost:3000/acme/umrah-2026'));

    expect(response.headers.get('x-middleware-rewrite')).toBe(
      'http://book.localhost:3000/book/acme/umrah-2026',
    );
  });

  it('rewrites on the staging booking host', async () => {
    const response = await middleware(requestFor('https://staging.book.rihlaah.com/acme/umrah'));

    expect(response.headers.get('x-middleware-rewrite')).toBe(
      'https://staging.book.rihlaah.com/book/acme/umrah',
    );
  });
});

describe('middleware on a booking host — org-scoped booking result', () => {
  it('rewrites the org-scoped success path onto /booking/success and keeps the query', async () => {
    const response = await middleware(
      requestFor('https://book.rihlaah.com/umrah-travel/booking/success?booking_id=abc'),
    );

    expect(response.headers.get('x-middleware-rewrite')).toBe(
      'https://book.rihlaah.com/booking/success?booking_id=abc',
    );
    expect(response.headers.get('location')).toBeNull();
  });
});

describe('middleware on a booking host — serve', () => {
  it('serves the booking flow pages as-is', async () => {
    const response = await middleware(
      requestFor('https://book.rihlaah.com/booking/success?booking_id=1'),
    );

    expect(response.headers.get('x-middleware-next')).toBe('1');
    expect(response.headers.get('x-middleware-rewrite')).toBeNull();
    expect(response.headers.get('location')).toBeNull();
  });

  it('forwards the org slug header on a served Hajj path, for its not-found page', async () => {
    const response = await middleware(
      requestFor('https://staging.book.rihlaah.com/hadj/celebrity-holidays-hajj/does-not-exist'),
    );

    expect(response.headers.get('x-middleware-next')).toBe('1');
    expect(response.headers.get('x-middleware-request-x-booking-org-slug')).toBe(
      'celebrity-holidays-hajj',
    );
  });

  it('serves the api routes as-is', async () => {
    const response = await middleware(requestFor('https://book.rihlaah.com/api/booking/create'));

    expect(response.headers.get('x-middleware-next')).toBe('1');
  });

  it('serves the payment pages as-is', async () => {
    const response = await middleware(requestFor('https://book.rihlaah.com/pay/abc-123'));

    expect(response.headers.get('x-middleware-next')).toBe('1');
  });
});

describe('middleware on a booking host — /book redirect', () => {
  it('permanently redirects a /book path to the branded path on the same host', async () => {
    const response = await middleware(
      requestFor('https://book.rihlaah.com/book/acme/umrah-2026?x=1'),
    );

    expect(response.status).toBe(308);
    expect(response.headers.get('location')).toBe('https://book.rihlaah.com/acme/umrah-2026?x=1');
  });

  it('redirects a bare /book to the booking host root', async () => {
    const response = await middleware(requestFor('https://book.rihlaah.com/book'));

    expect(response.status).toBe(308);
    expect(response.headers.get('location')).toBe('https://book.rihlaah.com/');
  });

  it('keeps the port when redirecting on the local booking host', async () => {
    const response = await middleware(requestFor('http://book.localhost:3000/book/acme/umrah'));

    expect(response.status).toBe(308);
    expect(response.headers.get('location')).toBe('http://book.localhost:3000/acme/umrah');
  });
});

describe('middleware on a booking host — not found', () => {
  it('serves the branded 404 page at the root instead of redirecting to the app host', async () => {
    const response = await middleware(requestFor('https://book.rihlaah.com/'));

    expect(response.status).toBe(404);
    expect(response.headers.get('x-middleware-rewrite')).toBe('https://book.rihlaah.com/book');
    expect(response.headers.get('location')).toBeNull();
  });

  it('serves the branded 404 page for an app path and drops its query', async () => {
    const response = await middleware(requestFor('https://book.rihlaah.com/login?next=%2F'));

    expect(response.status).toBe(404);
    expect(response.headers.get('x-middleware-rewrite')).toBe('https://book.rihlaah.com/book');
    expect(response.headers.get('location')).toBeNull();
  });

  it('answers a non-booking api path with a bodiless 404 rather than serving it', async () => {
    const response = await middleware(requestFor('https://book.rihlaah.com/api/admin/users'));

    expect(response.status).toBe(404);
    expect(response.headers.get('location')).toBeNull();
    expect(response.headers.get('x-middleware-next')).toBeNull();
    expect(response.headers.get('x-middleware-rewrite')).toBeNull();
  });

  it('never names the app host on a staging booking host', async () => {
    const response = await middleware(requestFor('https://staging.book.rihlaah.com/login'));

    expect(response.headers.get('location')).toBeNull();
    expect(response.headers.get('x-middleware-rewrite')).toBe(
      'https://staging.book.rihlaah.com/book',
    );
  });

  it('keeps the port when serving the 404 on the local booking host', async () => {
    const response = await middleware(requestFor('http://book.localhost:3000/login'));

    expect(response.headers.get('x-middleware-rewrite')).toBe('http://book.localhost:3000/book');
  });
});

// An organization's own domain must not display our branding, so it keeps the
// bodiless 404 rather than the Rihlaah "page not found" page.
describe('middleware on a custom booking domain — not found', () => {
  const original = process.env.BOOKING_CUSTOM_DOMAINS;

  beforeEach(() => {
    process.env.BOOKING_CUSTOM_DOMAINS = 'product.celebrityhajj.nl=celebrityhajj';
  });

  afterEach(() => {
    if (original === undefined) {
      delete process.env.BOOKING_CUSTOM_DOMAINS;
    } else {
      process.env.BOOKING_CUSTOM_DOMAINS = original;
    }
  });

  it('answers an unknown path with an empty 404, not the branded page', async () => {
    const response = await middleware(requestFor('https://product.celebrityhajj.nl/'));

    expect(response.status).toBe(404);
    expect(response.headers.get('x-middleware-rewrite')).toBeNull();
    expect(response.headers.get('location')).toBeNull();
  });
});

// The organization is implied by a registered custom domain, so the
// org-scoped result path canonicalizes onto the bare /booking/... form there
// instead of the apex hosts' rewrite-with-query behaviour.
describe('middleware on a custom booking domain — org-scoped booking result', () => {
  const original = process.env.BOOKING_CUSTOM_DOMAINS;

  beforeEach(() => {
    process.env.BOOKING_CUSTOM_DOMAINS = 'product.demotravel.nl=umrah-travel';
  });

  afterEach(() => {
    if (original === undefined) {
      delete process.env.BOOKING_CUSTOM_DOMAINS;
    } else {
      process.env.BOOKING_CUSTOM_DOMAINS = original;
    }
  });

  it('redirects the org-scoped success path onto the bare form on the same host', async () => {
    const response = await middleware(
      requestFor('https://product.demotravel.nl/umrah-travel/booking/success?booking_id=abc'),
    );

    expect(response.status).toBe(308);
    expect(response.headers.get('location')).toBe(
      'https://product.demotravel.nl/booking/success?booking_id=abc',
    );
  });
});
