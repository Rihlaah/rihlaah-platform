import type { Breadcrumb, ErrorEvent } from '@sentry/nextjs';

// Card #618: /activeren?token=<raw> carries a password-setting secret. Sentry
// records the page URL on every event and every navigation breadcrumb, so the
// token is masked before anything leaves the browser or the server.

const TOKEN_QUERY = /([?&]token=)[^&#\s]*/g;
const MASK = '[redacted]';

export function scrubActivationToken(value: string): string {
  return value.replace(TOKEN_QUERY, `$1${MASK}`);
}

function scrubString(value: unknown): unknown {
  return typeof value === 'string' ? scrubActivationToken(value) : value;
}

export function scrubSentryEvent(event: ErrorEvent): ErrorEvent {
  if (event.request) {
    event.request.url = scrubString(event.request.url) as string | undefined;
    event.request.query_string = undefined;
    if (event.request.headers?.referer) {
      event.request.headers.referer = scrubActivationToken(event.request.headers.referer);
    }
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
