import { isChaosEnabled } from './chaos-config';
import { type ChaosFault, matchFault } from './chaos-faults';
import { recordChaosHit } from './chaos-hits';
import { sleep } from './chaos-timing';

const DEFAULT_ERROR_STATUS = 503;
const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_LATENCY_MS = 2_000;
const TOO_MANY_REQUESTS = 429;

function faultHeaders(fault: ChaosFault, extra: Record<string, string> = {}): HeadersInit {
  return { 'x-chaos-fault': `${fault.target}:${fault.kind}`, ...extra };
}

function statusResponse(fault: ChaosFault, status: number, extra?: Record<string, string>) {
  const body = JSON.stringify({ error: 'chaos', target: fault.target });
  const headers = faultHeaders(fault, { 'content-type': 'application/json', ...extra });
  return new Response(body, { status, headers });
}

function malformedResponse(fault: ChaosFault): Response {
  const headers = faultHeaders(fault, { 'content-type': 'text/html' });
  return new Response('<html><body>chaos</body></html>', { status: 200, headers });
}

async function timeOut(fault: ChaosFault, signal?: AbortSignal | null): Promise<never> {
  await sleep(fault.latency_ms ?? DEFAULT_TIMEOUT_MS, signal);
  throw new DOMException(`chaos timeout (${fault.target})`, 'TimeoutError');
}

type RealFetch = () => Promise<Response>;

async function applyFault(
  fault: ChaosFault,
  init: RequestInit | undefined,
  realFetch: RealFetch,
): Promise<Response> {
  switch (fault.kind) {
    case 'error':
      return statusResponse(fault, fault.status ?? DEFAULT_ERROR_STATUS);
    case 'rate_limit':
      return statusResponse(fault, TOO_MANY_REQUESTS, { 'retry-after': '1' });
    case 'malformed':
      return malformedResponse(fault);
    case 'timeout':
      return timeOut(fault, init?.signal);
    case 'latency':
      await sleep(fault.latency_ms ?? DEFAULT_LATENCY_MS, init?.signal);
      return realFetch();
  }
}

// Disabled: returns `fetchImpl` itself, so the call path is exactly the old one.
export function chaosFetch(target: string, fetchImpl: typeof fetch = fetch): typeof fetch {
  if (!isChaosEnabled()) {
    return fetchImpl;
  }
  return async (input, init) => {
    const fault = await matchFault(target);
    if (!fault) {
      return fetchImpl(input, init);
    }
    await recordChaosHit(fault.id);
    return applyFault(fault, init, () => fetchImpl(input, init));
  };
}
