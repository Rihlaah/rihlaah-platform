import * as Sentry from '@sentry/nextjs';

import { redactText } from './redact';

import type { FailedRequestMeta } from './store-client';
import type { Event } from '@sentry/nextjs';

const FLUSH_TIMEOUT_MS = 2_000;
const EMAIL_ADDRESS = /[^\s@"'(<=]+@[^\s@"')>,]+\.[a-z]{2,}/gi;

// A JSON parse error quotes the body it could not read.
const QUOTED_BODY = /^[\s\S]*is not valid JSON$/;

// Postgres quotes the refused value at the end: `invalid input syntax for type uuid: "…"`.
const QUOTED_VALUE = /: "[\s\S]*"$/;

function withoutValues(message: string): string {
  const unquoted = message
    .replace(QUOTED_BODY, 'The body is not valid JSON')
    .replace(QUOTED_VALUE, ': [value]');
  return redactText(unquoted).replace(EMAIL_ADDRESS, '[email]');
}

/** No body, query, header, cookie, breadcrumb or address goes with these events. */
function withoutPersonalData<Sent extends Event>(event: Sent): Sent {
  delete event.request;
  delete event.user;
  delete event.breadcrumbs;
  for (const exception of event.exception?.values ?? []) {
    exception.value = exception.value && withoutValues(exception.value);
  }
  return event;
}

function inReportScope(meta: FailedRequestMeta, send: (scope: Sentry.Scope) => void): void {
  Sentry.withScope((scope) => {
    scope.setTags({
      reference: meta.reference,
      route: meta.route,
      status: String(meta.status),
      reason: meta.reason_code ?? meta.error_name ?? 'none',
    });
    scope.setTransactionName(`${meta.method} ${meta.route}`);
    scope.addEventProcessor(withoutPersonalData);
    send(scope);
  });
}

// Sentry skips an object it has seen. The thrown value goes on to onRequestError
// (instrumentation.ts), which must not report it a second time.
function markAsReported(thrown: unknown): void {
  if (typeof thrown === 'object' && thrown !== null && Object.isExtensible(thrown)) {
    Object.defineProperty(thrown, '__sentry_captured__', { value: true, writable: true });
  }
}

/**
 * The caught or thrown Error keeps its stack and Sentry's grouping. Anything else becomes an error
 * grouped per route and status: a plain object would be sent along with all its values.
 */
export function captureServerFailure(meta: FailedRequestMeta, error: unknown): void {
  inReportScope(meta, (scope) => {
    if (error instanceof Error) {
      Sentry.captureException(error);
      return;
    }
    scope.setFingerprint(['failed-request', meta.route, String(meta.status)]);
    Sentry.captureException(new Error(`${meta.method} ${meta.route} answered ${meta.status}`));
    markAsReported(error);
  });
}

export function captureRepeatedRefusal(meta: FailedRequestMeta): void {
  inReportScope(meta, (scope) => {
    const reason = meta.reason_code ?? 'none';
    scope.setFingerprint(['failed-request-repeated', meta.route, reason, String(meta.status)]);
    Sentry.captureMessage(
      `Repeated ${meta.status} (${reason}) on ${meta.method} ${meta.route}`,
      'warning',
    );
  });
}

export async function flushSentry(): Promise<void> {
  await Sentry.flush(FLUSH_TIMEOUT_MS);
}
