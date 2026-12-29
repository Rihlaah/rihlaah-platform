import { unstable_rethrow } from 'next/navigation';
import { after } from 'next/server';

import { isReported, keepsRequest, SERVER_ERROR } from './coverage-policy';
import { runWithFailureSlot } from './failure-context';
import { type Exchange, type Failure, metaOf, reportFailure } from './report';
import { EMPTY_BODY, readBodyContent } from './request-body';
import { captureServerFailure } from './sentry-events';

type RouteHandler = (...args: never[]) => Response | Promise<Response>;
type AnyHandler = (...args: unknown[]) => Response | Promise<Response>;

const METHODS_WITH_BODY = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function copyOfBody(request: Request | undefined): Request | undefined {
  try {
    // `clone` only after the method check: a static GET must not touch the request body.
    return request && METHODS_WITH_BODY.has(request.method) ? request.clone() : undefined;
  } catch {
    return undefined;
  }
}

function openExchange(route: string, request: Request | undefined): Exchange {
  return {
    route,
    reference: crypto.randomUUID(),
    slot: {},
    request,
    bodyCopy: copyOfBody(request),
  };
}

// Read now and not in after(): once the answer is sent, a body the handler left unread is gone.
function contentOf({ bodyCopy, route }: Exchange, status: number) {
  if (!keepsRequest(status)) {
    return null;
  }
  return bodyCopy ? readBodyContent(bodyCopy, route) : Promise.resolve(EMPTY_BODY);
}

function reportAfterAnswer(failure: Failure): void {
  try {
    after(() => reportFailure(failure));
  } catch {
    // Outside a request (a unit test, the build) there is nothing to report to.
  }
}

function reportAnswer(exchange: Exchange, response: Response): void {
  const { status } = response;
  const content = contentOf(exchange, status);
  const answer = response.clone();
  reportAfterAnswer({ ...exchange, status, answer, isThrown: false, content });
}

function answered(exchange: Exchange, response: Response): Response {
  try {
    if (isReported(response.status)) {
      reportAnswer(exchange, response);
    }
  } catch {
    // Reporting never changes the answer.
  }
  return response;
}

/** redirect(), notFound() and Next's own signals are not failures. */
function isControlFlow(error: unknown): boolean {
  try {
    unstable_rethrow(error);
    return false;
  } catch {
    return true;
  }
}

function reportThrown(exchange: Exchange): void {
  const content = contentOf(exchange, SERVER_ERROR);
  const failure = { ...exchange, status: SERVER_ERROR, answer: null, isThrown: true, content };
  // Captured before it is rethrown, so that this report is the one Sentry keeps.
  captureServerFailure(metaOf(failure, null), exchange.slot.error);
  reportAfterAnswer(failure);
}

function threw(exchange: Exchange, error: unknown): never {
  if (!isControlFlow(error)) {
    try {
      reportThrown({ ...exchange, slot: { error } });
    } catch {
      // The original error goes on whatever happens here.
    }
  }
  throw error;
}

function observe(route: string, handler: AnyHandler, args: unknown[]) {
  const exchange = openExchange(route, args[0] as Request | undefined);
  let result: Response | Promise<Response>;
  try {
    result = runWithFailureSlot(exchange.slot, () => handler(...args));
  } catch (error) {
    return threw(exchange, error);
  }
  // A handler that is not async stays not async.
  return result instanceof Promise
    ? result.then(
        (response) => answered(exchange, response),
        (error) => threw(exchange, error),
      )
    : answered(exchange, result);
}

/**
 * Wraps an API route handler so that its 400, 422 and 5xx answers and its thrown errors are
 * reported. `route` is the route pattern (`/api/trips/[tripId]`), never a filled-in path.
 */
export function withFailedRequestLog<Handler extends RouteHandler>(
  route: string,
  handler: Handler,
): Handler {
  const wrapped = (...args: unknown[]) => observe(route, handler as unknown as AnyHandler, args);
  return wrapped as unknown as Handler;
}
