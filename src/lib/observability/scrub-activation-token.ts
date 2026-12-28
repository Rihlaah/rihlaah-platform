import { PRIVATE_LINK_PAGES } from '@/lib/private-link/private-link-pages';

import type { Breadcrumb, ErrorEvent } from '@sentry/nextjs';

// Card #618: /activeren?token=<raw> carries a password-setting secret. Sentry
// records the page URL on every event and every navigation breadcrumb, so the
// token is masked before anything leaves the browser or the server.

// The pages behind a mailed link keep their token in a cookie, and src/proxy.ts names it in an
// internal request header (public-page-context.ts, JSON): a server event carries both.

// `#token=`: the link of a login of a company's own app (card #819).
const TOKEN_QUERY = /([?&#]token=)[^&#\s]*/g;
const TOKEN_JSON = /("token":")[^"]*/g;
const MASK = '[redacted]';

export function scrubActivationToken(value: string): string {
  return value.replace(TOKEN_QUERY, `$1${MASK}`);
}

function scrubString(value: unknown): unknown {
  return typeof value === 'string' ? scrubActivationToken(value) : value;
}

function mapValues(
  values: Record<string, string>,
  scrub: (value: string, name: string) => string,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(values).map(([name, value]) => [name, scrub(String(value), name)]),
  );
}

function scrubCookie(value: string, name: string): string {
  return PRIVATE_LINK_PAGES.some((page) => name.startsWith(page.cookiePrefix)) ? MASK : value;
}

function scrubCookieHeader(header: string): string {
  return header
    .split('; ')
    .map((cookie) => {
      const [name, ...value] = cookie.split('=');
      return value.length > 0 ? `${name}=${scrubCookie(value.join('='), name)}` : cookie;
    })
    .join('; ');
}

function scrubHeader(value: string, name: string): string {
  return name.toLowerCase() === 'cookie'
    ? scrubCookieHeader(value)
    : scrubActivationToken(value).replace(TOKEN_JSON, `$1${MASK}`);
}

/** The body goes as a whole: it can hold a token, a password or passport details. */
function scrubRequest(request: NonNullable<ErrorEvent['request']>): void {
  request.url = scrubString(request.url) as string | undefined;
  request.query_string = undefined;
  request.data = undefined;
  if (request.headers) {
    request.headers = mapValues(request.headers, scrubHeader);
  }
  if (request.cookies) {
    request.cookies = mapValues(request.cookies, scrubCookie);
  }
}

export function scrubSentryEvent(event: ErrorEvent): ErrorEvent {
  if (event.request) {
    scrubRequest(event.request);
  }
  if (event.transaction) {
    event.transaction = scrubActivationToken(event.transaction);
  }
  return event;
}

export function scrubSentryBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb {
  if (breadcrumb.data) {
    for (const key of ['from', 'to', 'url']) {
      breadcrumb.data[key] = scrubString(breadcrumb.data[key]);
    }
  }
  if (breadcrumb.message) {
    breadcrumb.message = scrubActivationToken(breadcrumb.message);
  }
  return breadcrumb;
}
