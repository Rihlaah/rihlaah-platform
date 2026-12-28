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

export function metaOf(failure: Failure, reasonCode: string | null): FailedRequestMeta {
  const { request, route, status, slot } = failure;
  const occurredAt = new Date().toISOString();
  return {
    reference: failure.reference,
    method: request?.method ?? 'GET',
    route,
    host: request?.headers ? hostOf(request.headers) : null,
    status,
    reason_code: reasonCode,
    error_name: slot.error instanceof Error ? slot.error.name : null,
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
  if (!isServerError && stored?.repeated) {
    captureRepeatedRefusal(meta);
  }
}

export async function reportFailure(failure: Failure): Promise<void> {
  try {
    await deliver(failure);
  } catch {
    // Never the contents: only where and what.
    console.error('[failed-request] not reported', {
      reference: failure.reference,
      route: failure.route,
      status: failure.status,
    });
  }
  await flushSentry().catch(() => undefined);
}
