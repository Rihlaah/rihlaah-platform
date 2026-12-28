import { describe, expect, it } from 'vitest';

import {
  PUBLIC_PAGE_CONTEXT_HEADER,
  type PublicPageContext,
  serializePublicPageContext,
} from '@/lib/i18n/public-page-context';
import {
  scrubActivationToken,
  scrubSentryBreadcrumb,
  scrubSentryEvent,
} from '@/lib/observability/scrub-activation-token';
import { privateLinkCookieName, privateLinkHandle } from '@/lib/private-link/link-cookie';
import {
  COMPLETE_PROFILE_LINK,
  PASSPORT_UPDATE_LINK,
  type PrivateLinkPage,
} from '@/lib/private-link/private-link-pages';

import type { ErrorEvent } from '@sentry/nextjs';

const RAW = 'AbC_dEf-123';

describe('scrubActivationToken', () => {
  it('masks the token query parameter and keeps the rest', () => {
    expect(scrubActivationToken(`https://app.rihlaah.com/activeren?token=${RAW}&x=1`)).toBe(
      'https://app.rihlaah.com/activeren?token=[redacted]&x=1',
    );
  });

  it('masks the token in the fragment of an app login link', () => {
    expect(scrubActivationToken(`https://www.example.nl/account/activeren#token=${RAW}`)).toBe(
      'https://www.example.nl/account/activeren#token=[redacted]',
    );
  });

  it('leaves URLs without a token alone', () => {
    expect(scrubActivationToken('/login?next=/dashboard')).toBe('/login?next=/dashboard');
  });
});

describe('Sentry hooks', () => {
  it('scrubs the request URL, query string and referer of an event', () => {
    const event = scrubSentryEvent({
      type: undefined,
      request: {
        url: `https://app.rihlaah.com/activeren?token=${RAW}`,
        query_string: `token=${RAW}`,
        headers: { referer: `https://app.rihlaah.com/activeren?token=${RAW}` },
      },
    } as ErrorEvent);

    expect(JSON.stringify(event)).not.toContain(RAW);
  });

  it('scrubs navigation breadcrumbs', () => {
    const breadcrumb = scrubSentryBreadcrumb({
      category: 'navigation',
      data: { from: `/activeren?token=${RAW}`, to: '/login' },
    });

    expect(JSON.stringify(breadcrumb)).not.toContain(RAW);
  });
});

// The shape of a server event as Sentry 11 sends it, taken from an error thrown on these pages
// (captured with a local DSN). The cookies are unfiltered here: the mask is ours, whatever Sentry
// filters by itself.
function serverEvent(page: PrivateLinkPage, context: PublicPageContext, token: string): ErrorEvent {
  const handle = privateLinkHandle(token);
  const cookieName = privateLinkCookieName(page, handle);
  return {
    type: undefined,
    event_id: '0f0e0d0c0b0a09080706050403020100',
    level: 'error',
    transaction: `POST ${page.path}`,
    exception: { values: [{ type: 'TypeError', value: 'x.map is not a function' }] },
    contexts: {
      nextjs: { request_path: `${page.path}?link=${handle}`, route_type: 'render' },
    },
    request: {
      method: 'POST',
      headers: {
        host: 'app.rihlaah.com',
        cookie: `rihlaah_locale=nl; ${cookieName}=${token}; theme=light`,
        'user-agent': 'curl/8.24.0',
        [PUBLIC_PAGE_CONTEXT_HEADER]: serializePublicPageContext(context),
      },
      cookies: { rihlaah_locale: 'nl', [cookieName]: token },
      data: JSON.stringify({ token, passport_number: 'SPECIMEN1' }),
    },
  } as ErrorEvent;
}

const UUID_TOKEN = '3b9f1c52-7d24-4e8a-9c61-5a0e2d7f8b13';
const HEX_TOKEN = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718';

describe.each([
  {
    page: COMPLETE_PROFILE_LINK,
    context: { kind: 'completion-page', token: UUID_TOKEN } as const,
    token: UUID_TOKEN,
  },
  {
    page: PASSPORT_UPDATE_LINK,
    context: { kind: 'passport-update-page', token: HEX_TOKEN } as const,
    token: HEX_TOKEN,
  },
])('a server error on $page.path', ({ page, context, token }) => {
  it('carries the token nowhere', () => {
    const event = scrubSentryEvent(serverEvent(page, context, token));

    expect(JSON.stringify(event)).not.toContain(token);
  });

  it('never carries the body of a request, which can hold passport details', () => {
    const event = scrubSentryEvent(serverEvent(page, context, token));

    expect(event.request?.data).toBeUndefined();
    expect(JSON.stringify(event)).not.toContain('SPECIMEN1');
  });

  it('keeps what helps to find the error', () => {
    const handle = privateLinkHandle(token);
    const cookieName = privateLinkCookieName(page, handle);

    expect(scrubSentryEvent(serverEvent(page, context, token))).toMatchObject({
      transaction: `POST ${page.path}`,
      exception: { values: [{ value: 'x.map is not a function' }] },
      contexts: { nextjs: { request_path: `${page.path}?link=${handle}` } },
      request: {
        headers: {
          cookie: `rihlaah_locale=nl; ${cookieName}=[redacted]; theme=light`,
          'user-agent': 'curl/8.24.0',
          [PUBLIC_PAGE_CONTEXT_HEADER]: `{"kind":"${context.kind}","token":"[redacted]"}`,
        },
        cookies: { rihlaah_locale: 'nl', [cookieName]: '[redacted]' },
      },
    });
  });
});

it('leaves an event without a request alone', () => {
  const event = { type: undefined, message: 'cron failed' } as ErrorEvent;

  expect(scrubSentryEvent(event)).toEqual({ type: undefined, message: 'cron failed' });
});
