import { NextRequest } from 'next/server';

import { beforeAll, describe, expect, it, vi } from 'vitest';

import {
  parsePublicPageContext,
  PUBLIC_PAGE_CONTEXT_HEADER,
  publicPageContextOf,
  publicPageContextOfReferer,
  serializePublicPageContext,
} from '@/lib/i18n/public-page-context';
import { privateLinkCookieName, privateLinkHandle } from '@/lib/private-link/link-cookie';
import { COMPLETE_PROFILE_LINK, PASSPORT_UPDATE_LINK } from '@/lib/private-link/private-link-pages';

import { proxy } from '@/proxy';

// Card #703: the request locale must know, before the page renders, which
// organisation a public page belongs to (its custom template is always Dutch;
// its default language helps signed-out visitors). The proxy forwards that as
// a request header it always sets or removes itself.

const BOOKING_ID = '6f1c2a34-5b6d-4e7f-8a9b-0c1d2e3f4a5b';
const PAYMENT_ID = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const COMPLETION_TOKEN = '3b9f1c52-7d24-4e8a-9c61-5a0e2d7f8b13';
const DATABASE_TOKEN = '00112233445566778899aabbccddeeff0011223344556677';
const PASSPORT_TOKEN = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718';
const COMPLETION_LINK = privateLinkHandle(COMPLETION_TOKEN);
const COMPLETION_COOKIE = privateLinkCookieName(COMPLETE_PROFILE_LINK, COMPLETION_LINK);
const PASSPORT_LINK = privateLinkHandle(PASSPORT_TOKEN);
const PASSPORT_COOKIE = privateLinkCookieName(PASSPORT_UPDATE_LINK, PASSPORT_LINK);
const FORWARDED = `x-middleware-request-${PUBLIC_PAGE_CONTEXT_HEADER}`;

function contextOf(url: string, cookies: Record<string, string> = {}) {
  const parsed = new URL(url, 'https://app.rihlaah.com');
  return publicPageContextOf(parsed.pathname, parsed.searchParams, (name) => cookies[name]);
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

  it('names the token of the profile completion page, from the cookie of its link', () => {
    const cookies = { [COMPLETION_COOKIE]: COMPLETION_TOKEN };
    const expected = { kind: 'completion-page', token: COMPLETION_TOKEN };

    expect(contextOf(`/booking/complete-profile?link=${COMPLETION_LINK}`, cookies)).toEqual(
      expected,
    );
    expect(contextOf(`/booking/complete-profile/?link=${COMPLETION_LINK}`, cookies)).toEqual(
      expected,
    );
  });

  it('ignores a profile completion link without its own cookie', () => {
    const page = `/booking/complete-profile?link=${COMPLETION_LINK}`;

    expect(contextOf(page)).toBeNull();
    expect(contextOf(page, { [COMPLETION_COOKIE]: BOOKING_ID })).toBeNull();
    expect(
      contextOf('/booking/complete-profile', { [COMPLETION_COOKIE]: COMPLETION_TOKEN }),
    ).toBeNull();
  });

  it('names the token of the passport update page, from the cookie of its link', () => {
    const cookies = { [PASSPORT_COOKIE]: PASSPORT_TOKEN };

    expect(contextOf(`/pelgrim/update-passport?link=${PASSPORT_LINK}`, cookies)).toEqual({
      kind: 'passport-update-page',
      token: PASSPORT_TOKEN,
    });
    expect(contextOf(`/pelgrim/update-passport?link=${PASSPORT_LINK}`)).toBeNull();
    expect(contextOf(`/booking/complete-profile?link=${PASSPORT_LINK}`, cookies)).toBeNull();
  });

  it('names the completion token as the database makes it (card #833)', () => {
    const link = privateLinkHandle(DATABASE_TOKEN);
    const cookies = { [privateLinkCookieName(COMPLETE_PROFILE_LINK, link)]: DATABASE_TOKEN };
    const context = { kind: 'completion-page', token: DATABASE_TOKEN } as const;

    expect(contextOf(`/booking/complete-profile?link=${link}`, cookies)).toEqual(context);
    expect(parsePublicPageContext(serializePublicPageContext(context))).toEqual(context);
  });

  it('ignores a token page without a usable token', () => {
    expect(contextOf('/booking/complete-profile')).toBeNull();
    expect(contextOf(`/booking/complete-profile?token=${COMPLETION_TOKEN}`)).toBeNull();
    expect(contextOf('/pelgrim/update-passport')).toBeNull();
    expect(contextOf(`/pelgrim/update-passport?token=${PASSPORT_TOKEN}`)).toBeNull();
  });

  it('ignores a result page without a valid booking id', () => {
    expect(contextOf('/booking/success?booking_id=abc')).toBeNull();
  });

  it('names the booking of the payment return page', () => {
    expect(contextOf(`/booking/return?booking_id=${BOOKING_ID}&payment_id=${PAYMENT_ID}`)).toEqual({
      kind: 'booking-result',
      bookingId: BOOKING_ID,
    });
  });

  it('names the payment of a pay page', () => {
    expect(contextOf(`/pay/${PAYMENT_ID}`)).toEqual({
      kind: 'payment-page',
      paymentId: PAYMENT_ID,
    });
    expect(contextOf(`/pay/${PAYMENT_ID}/`)).toEqual({
      kind: 'payment-page',
      paymentId: PAYMENT_ID,
    });
  });

  it('names the booking of the public checkout and payment method calls', () => {
    const expected = { kind: 'booking-result', bookingId: BOOKING_ID };
    expect(contextOf(`/api/booking/${BOOKING_ID}/checkout`)).toEqual(expected);
    expect(contextOf(`/api/booking/${BOOKING_ID}/payment-method`)).toEqual(expected);
  });

  it('ignores every other page', () => {
    expect(contextOf('/dashboard/organisator')).toBeNull();
    expect(contextOf('/pay/123')).toBeNull();
    expect(contextOf('/book')).toBeNull();
    expect(contextOf('/booking/return?booking_id=abc')).toBeNull();
    expect(contextOf('/api/booking/create')).toBeNull();
    expect(contextOf('/api/booking/not-a-uuid/checkout')).toBeNull();
  });
});

describe('publicPageContextOfReferer', () => {
  // A call from the browser (create booking, discard a pending booking, save a
  // draft) names no organisation; the page that made it does.
  const APP = 'app.rihlaah.com';

  it('takes the page that made the call as the context', () => {
    expect(publicPageContextOfReferer(`https://${APP}/book/acme/umrah-2027?utm=x`, APP)).toEqual({
      kind: 'booking-page',
      organizationSlug: 'acme',
    });
    expect(
      publicPageContextOfReferer(`https://${APP}/booking/success?booking_id=${BOOKING_ID}`, APP),
    ).toEqual({ kind: 'booking-result', bookingId: BOOKING_ID });
    expect(publicPageContextOfReferer(`https://${APP}/pay/${PAYMENT_ID}`, APP)).toEqual({
      kind: 'payment-page',
      paymentId: PAYMENT_ID,
    });
  });

  it('reads the branded path of a shared booking host', () => {
    expect(
      publicPageContextOfReferer('https://book.rihlaah.com/acme/umrah-2027', 'book.rihlaah.com'),
    ).toEqual({ kind: 'booking-page', organizationSlug: 'acme' });
    expect(
      publicPageContextOfReferer(
        `https://book.rihlaah.com/acme/booking/success?booking_id=${BOOKING_ID}`,
        'book.rihlaah.com',
      ),
    ).toEqual({ kind: 'booking-result', bookingId: BOOKING_ID });
  });

  it('has no context without a usable referer', () => {
    expect(publicPageContextOfReferer(null, APP)).toBeNull();
    expect(publicPageContextOfReferer('not a url', APP)).toBeNull();
    expect(publicPageContextOfReferer(`https://${APP}/dashboard/organisator`, APP)).toBeNull();
  });
});

describe('the header value', () => {
  it('round-trips', () => {
    const context = { kind: 'hajj-page', organizationSlug: 'acme' } as const;
    expect(parsePublicPageContext(serializePublicPageContext(context))).toEqual(context);
  });

  it('round-trips the token pages', () => {
    const completion = { kind: 'completion-page', token: COMPLETION_TOKEN } as const;
    const passport = { kind: 'passport-update-page', token: PASSPORT_TOKEN } as const;
    expect(parsePublicPageContext(serializePublicPageContext(completion))).toEqual(completion);
    expect(parsePublicPageContext(serializePublicPageContext(passport))).toEqual(passport);
  });

  it('rejects a token page with a token of the wrong shape', () => {
    expect(parsePublicPageContext('{"kind":"completion-page","token":"abc"}')).toBeNull();
    expect(parsePublicPageContext('{"kind":"passport-update-page","token":"abc"}')).toBeNull();
    expect(
      parsePublicPageContext(`{"kind":"passport-update-page","token":"${COMPLETION_TOKEN}"}`),
    ).toBeNull();
  });

  it('rejects anything that is not a context', () => {
    expect(parsePublicPageContext(null)).toBeNull();
    expect(parsePublicPageContext('nonsense')).toBeNull();
    expect(parsePublicPageContext('{"kind":"booking-result","bookingId":"x"}')).toBeNull();
    expect(parsePublicPageContext('{"kind":"other","organizationSlug":"acme"}')).toBeNull();
  });
});

describe('the proxy forwards the context', () => {
  // An app-host public route still builds the Supabase client before it passes.
  beforeAll(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key');
  });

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

  it('for the pay page and the payment return page', async () => {
    const pay = await proxy(requestFor(`https://app.rihlaah.com/pay/${PAYMENT_ID}`));
    expect(parsePublicPageContext(pay.headers.get(FORWARDED))).toEqual({
      kind: 'payment-page',
      paymentId: PAYMENT_ID,
    });

    const back = await proxy(
      requestFor(`https://app.rihlaah.com/booking/return?booking_id=${BOOKING_ID}`),
    );
    expect(parsePublicPageContext(back.headers.get(FORWARDED))).toEqual({
      kind: 'booking-result',
      bookingId: BOOKING_ID,
    });
  });

  it('for a public API call, from the page that made it', async () => {
    const response = await proxy(
      requestFor('https://app.rihlaah.com/api/booking/create', {
        referer: 'https://app.rihlaah.com/book/acme/umrah-2027',
      }),
    );

    expect(parsePublicPageContext(response.headers.get(FORWARDED))).toEqual({
      kind: 'booking-page',
      organizationSlug: 'acme',
    });
  });

  it('for the two token pages', async () => {
    const completion = await proxy(
      requestFor(`https://app.rihlaah.com/booking/complete-profile?link=${COMPLETION_LINK}`, {
        cookie: `${COMPLETION_COOKIE}=${COMPLETION_TOKEN}`,
      }),
    );
    expect(parsePublicPageContext(completion.headers.get(FORWARDED))).toEqual({
      kind: 'completion-page',
      token: COMPLETION_TOKEN,
    });

    const passport = await proxy(
      requestFor(`https://app.rihlaah.com/pelgrim/update-passport?link=${PASSPORT_LINK}`, {
        cookie: `${PASSPORT_COOKIE}=${PASSPORT_TOKEN}`,
      }),
    );
    expect(parsePublicPageContext(passport.headers.get(FORWARDED))).toEqual({
      kind: 'passport-update-page',
      token: PASSPORT_TOKEN,
    });
  });

  it('not for a link whose cookie belongs to another link', async () => {
    const response = await proxy(
      requestFor(`https://app.rihlaah.com/booking/complete-profile?link=${COMPLETION_LINK}`, {
        cookie: `${COMPLETION_COOKIE}=${BOOKING_ID}`,
      }),
    );

    expect(response.headers.get(FORWARDED)).toBeNull();
  });

  it('not for a page request, whatever its referer says', async () => {
    const response = await proxy(
      requestFor('https://app.rihlaah.com/login', {
        referer: 'https://app.rihlaah.com/book/acme/umrah-2027',
      }),
    );

    expect(response.headers.get(FORWARDED)).toBeNull();
  });
});
