import { NextRequest } from 'next/server';

import { describe, expect, it } from 'vitest';

import { middleware } from '@/middleware';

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

describe('middleware on a booking host — serve', () => {
  it('serves the booking flow pages as-is', async () => {
    const response = await middleware(
      requestFor('https://book.rihlaah.com/booking/success?booking_id=1'),
    );

    expect(response.headers.get('x-middleware-next')).toBe('1');
    expect(response.headers.get('x-middleware-rewrite')).toBeNull();
    expect(response.headers.get('location')).toBeNull();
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

describe('middleware on a booking host — app-host redirect', () => {
  it('sends the root to the app host', async () => {
    const response = await middleware(requestFor('https://book.rihlaah.com/'));

    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe('https://app.rihlaah.com/');
  });

  it('sends an app path to the app host with its query', async () => {
    const response = await middleware(requestFor('https://book.rihlaah.com/login?next=%2F'));

    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe('https://app.rihlaah.com/login?next=%2F');
  });

  it('sends a non-booking api path to the app host instead of serving it unauthenticated', async () => {
    const response = await middleware(requestFor('https://book.rihlaah.com/api/admin/users'));

    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe('https://app.rihlaah.com/api/admin/users');
    expect(response.headers.get('x-middleware-next')).toBeNull();
  });

  it('keeps the environment label when leaving a staging booking host', async () => {
    const response = await middleware(requestFor('https://staging.book.rihlaah.com/login'));

    expect(response.headers.get('location')).toBe('https://staging.app.rihlaah.com/login');
  });

  it('keeps the port when leaving the local booking host', async () => {
    const response = await middleware(requestFor('http://book.localhost:3000/login'));

    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe('http://localhost:3000/login');
  });
});
