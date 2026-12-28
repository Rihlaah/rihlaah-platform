import { readAnswerContent } from './answer-content';
import { SERVER_ERROR } from './coverage-policy';
import { type BodyContent } from './request-body';
import { hostOf, visitorHashOf } from './request-meta';
import { buildPayload } from './request-payload';
import { captureRepeatedRefusal, captureServerFailure, flushSentry } from './sentry-events';
import { type FailedRequestMeta, storeFailedRequest } from './store-client';

import type { FailureSlot } from './failure-slot';

/** One handled request, as the wrapper saw it. */
export interface Exchange {
  route: string;
  reference: string;
  slot: FailureSlot;
  request?: Request;
  /** A clone taken before the handler ran, for methods with a body. */
  bodyCopy?: Request;
}

export interface Failure extends Exchange {
  status: number;
  /** A clone of the answer; null when the handler threw. */
  answer: Response | null;
  /** True when the handler threw: Sentry already has it. */
  isThrown: boolean;
  /** The request body, for the answers whose full request is kept. */
  content: Promise<BodyContent> | null;
}

// The store refuses a whole report over one odd value, and these fields are kept unencrypted.
const CODE_PATTERN = /^[\w.:$-]{1,100}$/;
const HOST_PATTERN = /^[a-z0-9.-]{1,253}(:\d{1,5})?$/i;

function matching(pattern: RegExp, value: string | null): string | null {
  return value !== null && pattern.test(value) ? value : null;
}

export function metaOf(failure: Failure, reasonCode: string | null): FailedRequestMeta {
  const { request, route, status, slot } = failure;
  const occurredAt = new Date().toISOString();
  return {
    reference: failure.reference,
    method: request?.method ?? 'GET',
    route,
    host: matching(HOST_PATTERN, request?.headers ? hostOf(request.headers) : null),
    status,
    reason_code: matching(CODE_PATTERN, reasonCode),
    error_name: matching(CODE_PATTERN, slot.error instanceof Error ? slot.error.name : null),
    visitor_hash: request?.headers ? visitorHashOf(request.headers, route, occurredAt) : null,
    occurred_at: occurredAt,
  };
}

async function payloadOf(failure: Failure, responseBody: unknown) {
  const { request, slot } = failure;
  const content = await failure.content;
  if (!request?.url || !content) {
    return { payload: null, uploads: [] };
  }
  const payload = buildPayload({ request, content, error: slot.error, responseBody });
  return { payload, uploads: content.uploads };
}

async function deliver(failure: Failure): Promise<void> {
  const { reasonCode, body: responseBody } = await readAnswerContent(failure.answer);
  const meta = metaOf(failure, reasonCode);
  const isServerError = meta.status >= SERVER_ERROR;
  // Before the store call: a store that is down must not hide a server error.
  if (isServerError && !failure.isThrown) {
    captureServerFailure(meta, failure.slot.error);
  }
  const { payload, uploads } = await payloadOf(failure, responseBody);
  const stored = await storeFailedRequest(meta, payload, uploads).catch(() => null);
  if (!stored) {
    logUndelivered('not stored', failure);
  }
  if (!isServerError && stored?.repeated) {
    captureRepeatedRefusal(meta);
  }
}

// Never the contents: only where and what.
function logUndelivered(problem: string, { reference, route, status }: Failure): void {
  console.error(`[failed-request] ${problem}`, { reference, route, status });
}

export async function reportFailure(failure: Failure): Promise<void> {
  try {
    await deliver(failure);
  } catch {
    logUndelivered('not reported', failure);
  }
  await flushSentry().catch(() => undefined);
}
