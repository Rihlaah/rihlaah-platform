import { NextRequest } from 'next/server';

import { describe, expect, it } from 'vitest';

import {
  parsePublicPageContext,
  PUBLIC_PAGE_CONTEXT_HEADER,
  publicPageContextOf,
  serializePublicPageContext,
} from '@/lib/i18n/public-page-context';

import { proxy } from '@/proxy';

// Card #703: the request locale must know, before the page renders, which
// organisation a public page belongs to (its custom template is always Dutch;
// its default language helps signed-out visitors). The proxy forwards that as
// a request header it always sets or removes itself.

const BOOKING_ID = '6f1c2a34-5b6d-4e7f-8a9b-0c1d2e3f4a5b';
const FORWARDED = `x-middleware-request-${PUBLIC_PAGE_CONTEXT_HEADER}`;

function contextOf(url: string) {
  const parsed = new URL(url, 'https://app.rihlaah.com');
  return publicPageContextOf(parsed.pathname, parsed.searchParams);
}

function requestFor(url: string, headers: Record<string, string> = {}) {
  return new NextRequest(url, { headers: { host: new URL(url).host, ...headers } });
}

describe('publicPageContextOf', () => {
  it('names the organisation of a booking page', () => {
    expect(contextOf('/book/acme/umrah-2027')).toEqual({
      kind: 'booking-page',
      organizationSlug: 'acme',
    });
  });

  it('names the organisation of a Hajj page and its sub-pages', () => {
    expect(contextOf('/hadj/acme/hadj-2027/gids')).toEqual({
      kind: 'hajj-page',
      organizationSlug: 'acme',
    });
  });

  it('names the booking of a success or cancel page', () => {
    expect(contextOf(`/booking/success?booking_id=${BOOKING_ID}`)).toEqual({
      kind: 'booking-result',
      bookingId: BOOKING_ID,
    });
    expect(contextOf(`/booking/success?booking=${BOOKING_ID}`)).toEqual({
      kind: 'booking-result',
      bookingId: BOOKING_ID,
    });
    expect(contextOf(`/booking/cancel?booking_id=${BOOKING_ID}`)).toEqual({
      kind: 'booking-result',
      bookingId: BOOKING_ID,
    });
  });

  it('ignores a result page without a valid booking id', () => {
    expect(contextOf('/booking/success?booking_id=abc')).toBeNull();
  });

  it('ignores every other page', () => {
    expect(contextOf('/dashboard/organisator')).toBeNull();
    expect(contextOf('/pay/123')).toBeNull();
    expect(contextOf('/book')).toBeNull();
    expect(contextOf(`/booking/return?booking_id=${BOOKING_ID}`)).toBeNull();
  });
});

describe('the header value', () => {
  it('round-trips', () => {
    const context = { kind: 'hajj-page', organizationSlug: 'acme' } as const;
    expect(parsePublicPageContext(serializePublicPageContext(context))).toEqual(context);
  });

  it('rejects anything that is not a context', () => {
    expect(parsePublicPageContext(null)).toBeNull();
    expect(parsePublicPageContext('nonsense')).toBeNull();
    expect(parsePublicPageContext('{"kind":"booking-result","bookingId":"x"}')).toBeNull();
    expect(parsePublicPageContext('{"kind":"other","organizationSlug":"acme"}')).toBeNull();
  });
});

describe('the proxy forwards the context', () => {
  it('for a rewritten booking-host booking page', async () => {
    const response = await proxy(requestFor('https://book.rihlaah.com/acme/umrah-2027'));

    expect(parsePublicPageContext(response.headers.get(FORWARDED))).toEqual({
      kind: 'booking-page',
      organizationSlug: 'acme',
    });
  });

  it('for an org-scoped result page, from the rewritten path', async () => {
    const response = await proxy(
      requestFor(`https://book.rihlaah.com/acme/booking/success?booking_id=${BOOKING_ID}`),
    );

    expect(parsePublicPageContext(response.headers.get(FORWARDED))).toEqual({
      kind: 'booking-result',
      bookingId: BOOKING_ID,
    });
  });

  it('removes a context the browser sent itself', async () => {
    const spoofed = serializePublicPageContext({ kind: 'hajj-page', organizationSlug: 'x' });
    const response = await proxy(
      requestFor('https://book.rihlaah.com/pay/abc-123', { [PUBLIC_PAGE_CONTEXT_HEADER]: spoofed }),
    );

    expect(response.headers.get(FORWARDED)).toBeNull();
  });
});
